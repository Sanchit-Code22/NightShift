// The night as a whole: the report's sentence, crashes, grades, what went wrong, the exported file and the page for judges.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportHtml } from '../src/ui/public/js/export.js';
import { checkRows, hoursText, judgeRows, longestShift } from '../src/ui/public/js/judges.js';
import { parseRoute, reportStats } from '../src/ui/public/js/model.js';
import { coveredMs, crashWords, gradeSummary, gradeWords, latestShift, nightFacts, nightSentence, resumedFrom, wentWrong } from '../src/ui/public/js/night.js';
import { shiftWindow, skyModel } from '../src/ui/public/js/sky.js';

const local = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute);
const iso = (...time) => local(...time).toISOString();
const run = (caseId, outcome, from, to, extra = {}) => ({ runId: `${caseId}-1`, caseId, outcome, startedAt: iso(...from), updatedAt: iso(...to), finishedAt: iso(...to), crashes: [], tirionRuns: 2, checkpoints: 0, ...extra });
const crash = (stopped, resumed, fromSuperstep = 3) => ({ stoppedAt: iso(...stopped), resumedAt: iso(...resumed), fromSuperstep });
const shiftLog = (from, to, until) => ({ startedAt: iso(...from), endedAt: iso(...to), events: [{ event: 'shift.started', ts: iso(...from), data: { until: iso(...until) } }] });

test('the logs of one night are one shift, however often the crew was started again', () => {
  const shifts = [shiftLog([23, 1], [23, 5, 50], [23, 6]), shiftLog([22, 23], [23, 0, 30], [23, 6]), shiftLog([20, 23], [21, 6], [21, 6])];
  assert.deepEqual(latestShift(shifts), { startedAt: local(22, 23).getTime(), until: local(23, 6).getTime(), endedAt: local(23, 5, 50).getTime() });
  assert.equal(latestShift([]), undefined);
  assert.equal(latestShift([{ events: [], startedAt: null, endedAt: null }]), undefined);
});

test('overlapping work counts once', () => {
  assert.equal(coveredMs([[0, 10], [5, 20], [30, 40], [32, 35], [50, 50]]), 30);
  assert.equal(coveredMs([]), 0);
});

test('the sentence counts results, hours and crashes from the logs', () => {
  const runs = [
    run('case-001', 'solved', [23, 0], [23, 2], { crashes: [crash([23, 0, 30], [23, 1, 30])] }),
    run('case-002', 'unsolved', [23, 2], [23, 3], { crashes: [crash([23, 2, 10], [23, 2, 11])] }),
  ];
  const stats = reportStats(runs.map((r) => ({ run: r })));
  const facts = nightFacts(runs);
  assert.equal(facts.workedMs, (3 * 60 - 61) * 60_000, 'the time the crew was down does not count');
  assert.equal(nightSentence(stats, facts), 'The crew worked 2 cases for 1h 59m: 1 solved, 1 unsolved. 2 crashes, both resumed.');
  assert.equal(nightSentence(reportStats([]), nightFacts([])), 'No case has run yet.');
});

test('a run that was cut off and never taken up is a crash that was not resumed', () => {
  const lost = run('case-001', 'interrupted', [23, 0], [23, 1]);
  assert.deepEqual(nightFacts([lost]), { workedMs: 3_600_000, crashes: 1, resumed: 0 });
  assert.equal(nightFacts([{ ...lost, brokeOff: true }]).crashes, 0, 'it stopped by itself');
  assert.equal(crashWords({ crashes: 0, resumed: 0 }), 'No crashes.');
  assert.equal(crashWords({ crashes: 1, resumed: 1 }), '1 crash, resumed.');
  assert.equal(crashWords({ crashes: 3, resumed: 3 }), '3 crashes, all resumed.');
  assert.equal(crashWords({ crashes: 3, resumed: 2 }), '3 crashes, 2 resumed.');
  assert.match(resumedFrom(4), /^Resumed from step 4, finished work not repeated/);
  assert.match(resumedFrom(null), /from the beginning/);
});

test('grades are only counted where a grade file exists', () => {
  const words = (grades) => gradeWords(gradeSummary(grades.map((grade) => ({ grade }))));
  assert.equal(words([null, null]), 'Not graded yet');
  assert.equal(words([{ hiddenTestsPassed: true }, { hiddenTestsPassed: false }]), '1 of 2');
  assert.equal(words([{ hiddenTestsPassed: true }, null]), '1 of 1 (1 not graded yet)');
});

test('what went wrong groups the unsolved cases by reason and lists the open questions', () => {
  const runs = [
    run('case-001', 'unsolved', [23, 0], [23, 1], { reason: 'tests still fail' }),
    run('case-002', 'unsolved', [23, 1], [23, 2], { reason: 'tests still fail' }),
    run('case-003', 'solved', [23, 2], [23, 3], { crashes: [crash([23, 2, 10], [23, 2, 11])] }),
    { ...run('case-003', 'unsolved', [22, 23], [22, 23, 5], { reason: 'not signed in' }), runId: 'case-003-0' },
  ];
  const details = [{ run: runs[0], state: {} }, { run: runs[1] }, { run: runs[2], state: { timeOfDeath: { inconclusive: 'x' }, secondOpinion: { verdict: 'UNKNOWN' } } }];
  const sections = wentWrong(details, runs);
  assert.deepEqual(sections.map((s) => s.title), ['Unsolved cases, by reason', 'Time of death not found', 'Second opinion', 'Earlier runs that failed', 'Crashes']);
  assert.deepEqual(sections[0].items.map((i) => [i.text, i.runs.length]), [['tests still fail', 2]]);
  assert.equal(sections[3].items[0].text, 'not signed in');
  assert.match(sections[4].items[0].text, /1m 0s later\. Resumed from step 3/);
  assert.deepEqual(wentWrong([{ run: run('case-009', 'solved', [23, 0], [23, 1]), state: {} }], []), []);
});

test('the exported report is one file without scripts, loads nothing and escapes everything', () => {
  const html = reportHtml({
    title: 'Report', shift: 'Shift', sentence: 'It <b>worked</b>.', numbers: [['Solved', 1]],
    columns: ['Case', 'Status', 'Confidence'], numeric: [2],
    rows: [['case-001', ['Solved', 'solved'], 80]],
    wrong: [{ title: 'Unsolved', items: [{ text: '<script>x</script> in /Users/somebody/work and C:\\Users\\Some\\x', runs: [{ caseId: 'case-002' }] }] }],
    made: 'today',
  });
  assert.match(html, /^<!doctype html>/);
  assert.doesNotMatch(html, /<script|<link|src=|url\(|https?:|somebody|Users/);
  assert.ok(html.includes('It &lt;b&gt;worked&lt;/b&gt;.') && html.includes('~/work'));
  assert.ok(html.includes('<td><code>case-001</code></td><td class="solved">Solved</td><td class="num">80</td>'));
});

const verified = {
  ok: true, problems: [],
  logs: [{ file: 'runs/a.jsonl', ok: true }],
  cases: [{ runId: 'case-001-1', problems: [], fixStatus: 'not checked' }],
  shifts: [], resumes: [],
};
const shiftRow = (hours) => ({ startedAt: iso(22, 23), endedAt: iso(23, 5), hours, workingHours: 5.5, gaps: [] });

test('the page for judges has the five scoring points and only links that exist', () => {
  const solved = run('case-001', 'solved', [23, 0], [23, 1]);
  const rows = judgeRows({ details: [{ run: solved, state: { secondOpinion: { verdict: 'HOLDS' } }, events: [] }], runs: [solved], verified });
  assert.equal(rows.reduce((sum, r) => sum + r.points, 0), 100);
  for (const { href, text } of rows.flatMap((r) => r.proof).flatMap((p) => p.links)) {
    assert.ok(text);
    if (href.startsWith('#')) assert.notEqual(parseRoute(href).name, undefined, href);
    else assert.match(href, /^https:\/\/github\.com\/Sanchit-Code22\/NightShift\//);
  }
  const words = JSON.stringify(judgeRows({ details: [], runs: [], verified }));
  assert.match(words, /No full shift is in the logs yet/);
  assert.match(words, /No case is solved yet/);
});

test('the log checks say what is missing instead of calling it fine', () => {
  const row = (data, name) => checkRows(data).find((r) => r[0] === name);
  assert.equal(row(verified, 'Hours')[1], undefined);
  assert.equal(row({ ...verified, shifts: [shiftRow(2), shiftRow(6.2)] }, 'Hours')[1], true);
  assert.equal(row({ ...verified, shifts: [shiftRow(2)] }, 'Hours')[1], false);
  assert.equal(row(verified, 'Log integrity')[1], true);
  assert.equal(row({ ...verified, logs: [] }, 'Log integrity')[1], false);
  assert.equal(row({ ...verified, logs: [{ ok: false }] }, 'Log integrity')[1], false);
  assert.equal(longestShift([]), undefined);
  assert.equal(hoursText(6.999), '7h 0m');
});

test('the address can name a tab of a run', () => {
  assert.deepEqual(parseRoute('#/judges'), { name: 'judges' });
  assert.deepEqual(parseRoute('#/run/case-001-20260101120000/handoffs'), { name: 'run', runId: 'case-001-20260101120000', tab: 'handoffs' });
  assert.deepEqual(parseRoute('#/run/case-001-20260101120000/x'), { name: 'notfound' });
});

test('a logged shift sets the sky, also in daytime; a crash in a case log is marked on it', () => {
  const shift = { startedAt: local(23, 10, 20).getTime(), until: local(23, 17).getTime(), endedAt: local(23, 16).getTime() };
  const worked = run('case-001', 'solved', [23, 10, 21], [23, 12], { crashes: [crash([23, 11], [23, 11, 1], 2)] });
  const events = [{ event: 'run.started', ts: worked.startedAt, data: {} }, { event: 'run.finished', ts: worked.finishedAt, data: {} }];
  const window = shiftWindow([events], local(23, 13).getTime(), false, shift);
  assert.deepEqual([window.from, window.to], [local(23, 10).getTime(), local(23, 17).getTime()]);
  const model = skyModel([{ run: worked, events }], local(23, 13).getTime(), [], shift);
  assert.deepEqual(model.drills.map((d) => d.label), ['crew killed at 11:00', 'crew resumed at 11:01. Resumed from step 2, finished work not repeated']);
  assert.equal(model.remaining, '4h until 17:00');
  const older = { ...worked, runId: 'case-001-0' };
  assert.equal(skyModel([], local(23, 13).getTime(), [], shift, [older]).drills.length, 2, 'also in a run that does not stand for its case');
  const drill = [{ events: [{ event: 'drill.kill', ts: iso(23, 11), data: { runId: worked.runId } }] }];
  assert.equal(skyModel([{ run: worked, events }], local(23, 13).getTime(), drill, shift).drills.length, 1, 'a kill on record is not marked twice');
});
