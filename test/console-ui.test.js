// The pure parts of the console's frontend: step strips, status and Markdown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { ICONS } from '../src/ui/public/js/icons.js';
import { parseDiff, parseMarkdown, reportDiff } from '../src/ui/public/js/markdown.js';
import { attemptCount, caseCounts, caseRows, causeText, crashesOf, eventIcon, eventLine, filterGroup, firstDifference, fitAxis, formatMs, idleLine, laneTrace, liveAxis, morningLine, parseRoute, reportStats, representativeRun, resumeNote, retryCounts, runStatus, shiftDay, shortMs, sortDetails, statusLine, stepStrip, summaryText, timeAxis } from '../src/ui/public/js/model.js';
import { shiftOver, shiftWindow, skyModel, stars } from '../src/ui/public/js/sky.js';

const ev = (event, data = {}, ts = '2026-01-01T00:00:00.000Z') => ({ event, data, ts });

test('step strip follows retries and failures', () => {
  const events = [
    ev('step.started', { step: 'verify-1' }),
    ev('step.finished', { step: 'verify-1', ms: 10, summary: { verified: false } }),
    ev('step.started', { step: 'treat-2' }),
  ];
  const running = stepStrip(events, 'running');
  assert.equal(running[3].status, 'running');
  assert.equal(running[3].attempt, 2);
  assert.equal(running[4].status, 'failed');
  assert.equal(running[6].status, 'pending');
  assert.equal(stepStrip(events, 'interrupted')[3].status, 'failed');
  assert.equal(stepStrip(events, 'unsolved')[6].status, 'skipped');
  assert.deepEqual(retryCounts(events), { fix: 1, connection: 0 });
});

test('a step that finished with a warning is not shown as done', () => {
  const status = (step, summary) => {
    const events = [ev('step.finished', { step, ms: 1, summary })];
    return stepStrip(events, 'solved').find((s) => step.startsWith(s.key)).status;
  };
  assert.equal(status('bisect', { inconclusive: 'cannot build' }), 'warning');
  for (const verdict of ['UNKNOWN', 'COULD_NOT_CHECK', 'BROKEN']) assert.equal(status('second-opinion', { verdict }), 'warning');
  assert.equal(status('second-opinion', { verdict: 'HOLDS' }), 'done');
  assert.equal(status('verify-1', { verified: false }), 'failed');
});

test('a resume after a crash is marked, a resume of a finished run is not', () => {
  assert.deepEqual(crashesOf([ev('run.started', {}, 'a'), ev('run.resumed', { fromSuperstep: 3 }, 'b')]), [{ stoppedAt: 'a', resumedAt: 'b', fromSuperstep: 3 }]);
  assert.deepEqual(crashesOf([ev('run.finished'), ev('run.resumed')]), []);
  assert.deepEqual(crashesOf([ev('run.failed'), ev('run.resumed')]), [], 'the crew stopped by itself');
  assert.deepEqual(crashesOf([ev('run.started')]), []);
  assert.equal(resumeNote(ev('run.resumed', { fromSuperstep: 3 })), 'Resumed from step 3, finished work not repeated.');
  assert.match(resumeNote(ev('run.resumed', { fromSuperstep: null })), /no checkpoint yet/);
});

test('cases without a run wait in the queue, #/morning is the report, times are compact', () => {
  const rows = caseRows([{ id: 'case-001' }, { id: 'case-002' }], [{ caseId: 'case-002', runId: 'case-002-1', outcome: 'solved' }]);
  assert.deepEqual(rows.map((r) => [r.id, r.run?.runId]), [['case-001', undefined], ['case-002', 'case-002-1']]);
  assert.deepEqual(caseCounts(rows), { solved: 1, unsolved: 0, stopped: 0, running: 0, queued: 1 });
  assert.equal(idleLine(11), 'Off duty. 11 cases waiting for the next shift.');
  assert.equal(idleLine(1), 'Off duty. 1 case waiting for the next shift.');
  assert.equal(idleLine(1, true), 'Shift over at 06:00. See the morning report.');
  assert.deepEqual(parseRoute('#/runs'), { name: 'runs' });
  assert.deepEqual(parseRoute('#/morning'), { name: 'report' });
  assert.deepEqual(parseRoute('#/report'), { name: 'report' });
  assert.deepEqual(parseRoute(''), { name: 'live' });
  assert.deepEqual(parseRoute('#/run/case-001-20260101120000'), { name: 'run', runId: 'case-001-20260101120000' });
  assert.deepEqual(parseRoute('#/case/case-001'), { name: 'case', caseId: 'case-001' });
  for (const bad of ['../x', '%2e%2e', 'case-1', 'case-001-123', '//evil', 'http://x']) {
    assert.deepEqual(parseRoute(`#/run/${bad}`), { name: 'notfound' }, bad);
    assert.deepEqual(parseRoute(`#/case/${bad}`), { name: 'notfound' }, bad);
  }
  assert.deepEqual(stars('abc', 0, 1e12).slice(0, 5), [
    { x: 0.5166419988963753, y: 0.6596221292857081, opacity: 0.30056389791425314 },
    { x: 0.9036288792267442, y: 0.6176504602190107, opacity: 0.5165402435464784 },
    { x: 0.3777888724580407, y: 0.3158641420304775, opacity: 0.4564598395256325 },
    { x: 0.8981193045619875, y: 0.44252359215170145, opacity: 0.39473066485952585 },
    { x: 0.7780813311692327, y: 0.21016069618053734, opacity: 0.3994618496624753 },
  ]);
  assert.equal(formatMs(252_000), '4m 12s');
  assert.equal(shortMs(1_800_000), '30m');
});

test('single line breaks in a paragraph stay line breaks', () => {
  const [block] = parseMarkdown('Run: x\nOutcome: **solved**\nConfidence: 1');
  assert.deepEqual(
    block.inline.map((p) => p.type),
    ['text', 'break', 'text', 'bold', 'break', 'text'],
  );
});

test('a silent or failed run is interrupted, not running', () => {
  const at = Date.parse('2026-01-01T00:00:00.000Z');
  assert.equal(runStatus({ events: [ev('step.started')], now: at + 1000 }), 'running');
  assert.equal(runStatus({ events: [ev('step.started')], now: at + 3_600_000 }), 'interrupted');
  assert.equal(runStatus({ events: [ev('run.failed')], now: at }), 'interrupted');
});

test('status line and the run that stands for a case', () => {
  const run = { caseId: 'case-007', step: 'treat-2', tirion: { role: 'treat' }, outcome: 'running', activeMs: 250_000, updatedAt: '2026-01-01T00:00:00.000Z' };
  assert.equal(statusLine(run, Date.parse(run.updatedAt) + 2000), 'Fixing case-007, attempt 2 of 3, 4m 12s');
  assert.equal(attemptCount({ attempts: [{}] }, [ev('step.started', { step: 'treat-2' })]), 2);
  const runs = [
    { runId: 'case-007-2', outcome: 'interrupted' },
    { runId: 'case-007-1', outcome: 'solved' },
  ];
  assert.equal(representativeRun(runs).runId, 'case-007-1');
});

const at = (minute) => `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;

test('a lane has one segment per step and marks a crash', () => {
  const events = [
    ev('step.started', { step: 'intake' }, at(0)),
    ev('step.finished', { step: 'intake', summary: {} }, at(1)),
    ev('step.started', { step: 'bisect' }, at(1)),
    ev('step.finished', { step: 'bisect', summary: { inconclusive: 'x' } }, at(2)),
    ev('step.started', { step: 'treat-1' }, at(2)),
    ev('run.resumed', {}, at(20)),
    ev('step.started', { step: 'treat-2' }, at(21)),
  ];
  const { segments, resumes } = laneTrace(events, 'running', Date.parse(at(30)));
  assert.deepEqual(
    segments.map((s) => [s.label, s.status]),
    [['Intake', 'done'], ['Time of death', 'warning'], ['Fix', 'done'], ['Fix 2', 'running']],
  );
  assert.equal(segments[2].end, Date.parse(at(2)), 'the time of the crash is a gap');
  assert.equal(segments[3].end, Date.parse(at(30)));
  assert.deepEqual(resumes.map((r) => [r.killedAt, r.at]), [[Date.parse(at(2)), Date.parse(at(20))]]);
  assert.equal(laneTrace(events, 'interrupted', Date.parse(at(30))).segments[3].status, 'failed');
});

test('the time axis spans whole hours from the first event to now', () => {
  const now = Date.parse(at(30)) + 3 * 3_600_000;
  const axis = timeAxis([ev('run.started', {}, at(10))], now);
  assert.ok(axis.from <= Date.parse(at(10)) && axis.to > now);
  assert.equal((axis.to - axis.from) % 3_600_000, 0);
  // Whole local hours, so the count depends on the time zone's offset.
  assert.equal(axis.ticks.length, (axis.to - axis.from) / 3_600_000);
});

test('one run gets an axis fitted to it', () => {
  const axis = fitAxis(Date.parse(at(0)), Date.parse(at(2)) + 15_000);
  assert.equal(axis.every, 30_000);
  assert.ok(axis.from <= Date.parse(at(0)) && axis.to >= Date.parse(at(2)) + 15_000);
  assert.ok(axis.ticks.length <= 8);
});

test('the live timeline fits short activity with minute ticks, long activity with hours', () => {
  const short = liveAxis([ev('run.started', {}, at(0))], Date.parse(at(2)));
  assert.equal(short.every, 60_000);
  assert.ok(short.to - short.from <= 3 * 60_000);
  const long = liveAxis([ev('run.started', {}, at(0))], Date.parse(at(0)) + 5 * 3_600_000);
  assert.equal(long.every, 3_600_000);
});

// Local times, as the shift is: day 22 is the evening, day 23 the morning after.
const local = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const logged = (event, ...time) => ev(event, {}, new Date(local(...time)).toISOString());

test('the shift window runs from the first event of the night to 06:00, or later', () => {
  const night = [[logged('run.started', 22, 23, 40), logged('run.finished', 23, 1, 42)]];
  const window = shiftWindow(night, local(23, 2));
  assert.deepEqual([window.from, window.to], [local(22, 23), local(23, 6)]);
  assert.equal(shiftWindow([[logged('run.started', 23, 5), logged('run.finished', 23, 6, 20)]], local(23, 9)).to, local(23, 6, 20));
  const resumed = [[logged('run.started', 22, 1), logged('run.resumed', 22, 18, 30)]];
  assert.equal(shiftWindow(resumed, local(22, 19)).from, local(22, 18), 'a resume belongs to the night it happens in');
  assert.deepEqual([shiftWindow([], local(22, 12)).from, shiftWindow([], local(22, 12)).to], [local(22, 22), local(23, 6)]);
  assert.equal(shiftOver(night, local(23, 5, 59)), false);
  assert.equal(shiftOver(night, local(23, 6)), true);
  assert.equal(shiftOver(night, local(23, 22)), false);
  assert.equal(shiftOver([], local(23, 7)), false);
});

test('the sky marks finished cases, shows now while running and keeps its stars', () => {
  const lane = (caseId, outcome, minute, extra = {}) => ({
    run: { runId: `${caseId}-1`, caseId, outcome, confidence: 82, finishedAt: outcome === 'running' ? null : new Date(local(23, 1, minute)).toISOString(), ...extra },
    events: [logged('run.started', 22, 22, 5)],
  });
  const done = [lane('case-001', 'solved', 42), lane('case-002', 'unsolved', 43), lane('case-003', 'interrupted', 10)];
  const running = lane('case-007', 'running', 0, { step: 'treat-2' });
  const model = skyModel([...done, running], local(23, 1, 43));
  assert.deepEqual(model.marks.map((m) => [m.caseId, m.level]), [['case-001', 0], ['case-002', 1]]);
  assert.equal(model.marks[0].label, 'case-001 solved at 01:42, confidence 82');
  assert.equal(model.line.label, 'now 01:43, fixing case-007');
  assert.equal(model.remaining, '4h 17m until 06:00');
  assert.equal(model.glyph.kind, 'moon');
  assert.equal(model.ticks[0].label, '22:00');
  assert.equal(model.ticks.at(-1).label, '06:00');
  assert.deepEqual(model.stops.slice(-2).map((s) => s.tone), ['predawn', 'dawn']);
  assert.match(model.summary, /^Shift from 22:00 to 06:00\. Finished: 1 solved, 1 unsolved, 0 stopped\./);

  const morning = skyModel(done, local(23, 5, 30));
  assert.deepEqual([morning.glyph.kind, morning.line], ['sun', undefined]);
  assert.equal(skyModel(done, local(23, 7)).glyph, undefined);

  const [from, to] = [local(22, 22), local(23, 6)];
  const drawn = stars(from, from, to);
  assert.deepEqual(drawn, stars(from, from, to));
  assert.ok(drawn.length > 0 && drawn.length <= 40);
  assert.ok(drawn.every((s) => s.opacity >= 0.3 && s.opacity <= 0.6 && from + s.x * (to - from) < local(23, 5)));
});

test('the sky shows the kills and resumes of the night', () => {
  const at = (minute) => new Date(local(23, 1, minute)).toISOString();
  const drills = [{ events: [{ event: 'drill.kill', ts: at(10) }, { event: 'drill.resumed', ts: at(11) }, { event: 'drill.kill', ts: new Date(local(20, 1)).toISOString() }] }];
  const model = skyModel([{ run: { outcome: 'solved', caseId: 'case-001', finishedAt: at(42) }, events: [logged('run.started', 22, 22, 5)] }], local(23, 2), drills);
  assert.deepEqual(model.drills.map((d) => [d.kind, d.label]), [['kill', 'crew killed at 01:10'], ['resumed', 'crew resumed at 01:11']]);
  assert.deepEqual(skyModel([], local(23, 2)).drills, []);
});

test('a finished re-check does not replace the result of a case', () => {
  const solved = { runId: 'case-001-1', outcome: 'solved' };
  const again = { runId: 'case-001-2', outcome: 'unsolved', round: 'recheck' };
  assert.equal(representativeRun([solved, again]), solved);
  assert.equal(representativeRun([solved, { ...again, outcome: 'running' }]).runId, again.runId);
});

test('the morning headline', () => {
  assert.equal(morningLine({ solved: 31, cases: 48 }, true), '31 of 48 bugs closed with passing tests by 06:00.');
  assert.equal(morningLine({ solved: 1, cases: 1 }, false), '1 of 1 bug closed with passing tests so far.');
  assert.equal(morningLine({ solved: 0, cases: 0 }, true), 'No bugs worked yet.');
});

test('events read as plain English, never event names, each with a known icon', () => {
  const events = ['run.started', 'run.resumed', 'run.finished', 'run.failed', 'case.ended', 'step.started', 'step.finished', 'step.failed', 'tirion.started', 'tirion.finished', 'tirion.retry', 'tirion.permissions', 'bisect.result', 'verify.failed', 'report.written', 'something.new'];
  for (const name of events) {
    const entry = ev(name, { step: 'treat-1', summary: {} });
    const line = eventLine(entry);
    assert.doesNotMatch(line, /[a-z]\.[a-z]|\u00b7|undefined/, `${name}: ${line}`);
    assert.ok(ICONS[eventIcon(entry)[0]], name);
  }
  assert.equal(eventLine(ev('run.finished', { outcome: 'solved' })), 'Run finished: solved');
});

const detail = (caseId, outcome, confidence, activeMs, state = {}) => ({ run: { caseId, outcome, confidence, activeMs }, state });

test('the morning summary, its numbers, the filter groups, sorting and the cause', () => {
  const details = [
    detail('case-001', 'solved', 80, 30, { secondOpinion: { verdict: 'HOLDS' } }),
    detail('case-002', 'interrupted', null, 10),
    detail('case-003', 'solved', 71, 20),
    detail('case-004', 'stopped', 0, 40),
  ];
  const stats = reportStats(details);
  assert.equal(stats.average, 76);
  const text = summaryText('Title', 'The sentence.', details);
  assert.ok(text.startsWith('Title\nThe sentence.\n'));
  assert.ok(text.includes('- case-001: Solved, confidence 80/100, second opinion: Holds'));
  const ids = (sort) => sortDetails(details, sort).map((d) => d.run.caseId.slice(-1)).join('');
  assert.equal(ids({ key: 'confidence', direction: 'descending' }), '1342');
  assert.equal(ids({ key: 'confidence', direction: 'ascending' }), '4312');
  assert.equal(ids({ key: 'duration', direction: 'ascending' }), '2314');
  assert.deepEqual(['solved', 'unsolved', 'running', 'interrupted', 'stopped'].map(filterGroup), ['solved', 'unsolved', 'running', 'unsolved', 'stopped']);
  assert.match(shiftDay(new Date(2026, 11, 23, 3, 0)), /22 Dec/);
  const state = { fix: {}, attempts: [{ summary: 'Done.\n\n**Cause:** a bad pattern.\n\n**Fix:** changed it.' }] };
  assert.equal(causeText(state), 'a bad pattern.');
  assert.equal(causeText({ attempts: state.attempts }), undefined);
});

test('only the first differing line of the repro output is picked', () => {
  const output = (expected, actual) => `FAIL: output differs\nexpected: ${JSON.stringify(expected)}\nactual:   ${JSON.stringify(actual)}`;
  assert.deepEqual(firstDifference(output('a\n\nb\nc', 'a\nB\nC')), { line: 2, expected: 'b', actual: 'B' });
  assert.deepEqual(firstDifference(output('a\n\nb', 'a\nb')), { line: 2, expected: '', actual: 'b' });
  assert.equal(firstDifference('expected: "a\\nb\nactual:   "a\\nc').actual, 'c', 'a cut-off string still compares');
  assert.equal(firstDifference('repro could not run: x'), undefined);
});

test('a diff is split into files with line numbers and counts', () => {
  const diff = 'diff --git a/x.ts b/x.ts\nindex 1..2 100644\n--- a/x.ts\n+++ b/x.ts\n@@ -5,2 +5,3 @@ f\n same\n-old\n+new\n+++more\n';
  const [file] = parseDiff(diff);
  assert.deepEqual([file.path, file.added, file.removed], ['x.ts', 2, 1]);
  assert.deepEqual(file.lines.map((l) => [l.kind, l.old, l.new]), [['hunk', undefined, undefined], ['same', 5, 5], ['del', 6, undefined], ['add', undefined, 6], ['add', undefined, 7]]);
});

test('every icon the screens ask for exists, and nothing sets a style attribute or innerHTML', () => {
  const names = ['check-circle', 'x-circle', 'alert-triangle', 'loader', 'circle', 'minus-circle', 'git-commit', 'clock', 'play', 'list', 'file-text', 'shield-check', 'sun', 'moon', 'chevron-right', 'network', 'inbox', 'flask', 'commit-clock', 'scalpel', 'magnifier', 'users'];
  assert.deepEqual(Object.keys(ICONS).sort(), [...names].sort());
  const dir = new URL('../src/ui/public/js/', import.meta.url);
  for (const file of readdirSync(dir)) {
    // The page's Content-Security-Policy would drop inline styles.
    assert.doesNotMatch(readFileSync(new URL(file, dir), 'utf8'), /innerHTML|style:|setAttribute\('style'/, file);
  }
});

test('Markdown becomes data, and HTML in it stays text', () => {
  const blocks = parseMarkdown('# T\n\n<img src=x onerror=alert(1)> **b**\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\n## not a heading\n```\n');
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'paragraph', 'table', 'code'],
  );
  assert.deepEqual(blocks[1].inline[0], { type: 'text', text: '<img src=x onerror=alert(1)> ' });
  assert.deepEqual(blocks[1].inline[1], { type: 'bold', text: 'b' });
});

test('the fix diff is only taken from the report of the same run', () => {
  const report = 'Run: case-001-1\n\n## Fix\nBranch x.\n```diff\n+new\n-old\n```\n';
  assert.equal(reportDiff(report, 'case-001-1'), '+new\n-old');
  assert.equal(reportDiff(report, 'case-001-2'), undefined);
});
