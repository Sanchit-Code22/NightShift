import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportHtml } from '../src/ui/public/js/export.js';
import { holdUp, killLog, needsYou, nightFacts, nightSentence, tonightRuns } from '../src/ui/public/js/night.js';

const run = (caseId, outcome, extra = {}) => ({ caseId, runId: `${caseId}-${outcome}-${Math.random()}`, outcome, crashes: [], ...extra });

test('needsYou lists broken fixes, then unsolved cases, then shaky fixes, and skips the rest', () => {
  const details = [
    { run: run('a', 'solved', { confidence: 40 }), state: {} },
    { run: run('b', 'solved', { confidence: 95 }), state: { secondOpinion: { verdict: 'BROKEN', summary: `**It broke** ${'x'.repeat(300)}` } } },
    { run: run('c', 'unsolved', { reason: 'ran out of attempts\nmore text' }), state: {} },
    { run: run('d', 'solved', { confidence: 90 }), state: { secondOpinion: { verdict: 'HOLDS' } } },
    { run: run('e', 'running' ), state: {} },
  ];
  const lines = needsYou(details);
  assert.deepEqual(lines.map((l) => [l.caseId, l.action]), [['b', 'review before merging'], ['c', 'look at the reason'], ['a', 'check the fix']]);
  assert.ok(lines[0].reason.length <= 140 && lines[0].reason.startsWith('It broke'));
  assert.equal(lines[1].reason, 'ran out of attempts');
  assert.equal(lines[2].confidence, 40);
  assert.deepEqual(needsYou([]), []);
});

test('the header sentence describes tonight only', () => {
  const crash = { stoppedAt: '2026-01-01T03:00:00Z', resumedAt: '2026-01-01T03:02:00Z', fromSuperstep: 1 };
  const old = run('old', 'solved', { startedAt: '2025-12-30T20:00:00Z', updatedAt: '2025-12-30T23:00:00Z', crashes: [crash, crash] });
  const now = run('now', 'solved', { startedAt: '2026-01-01T01:00:00Z', updatedAt: '2026-01-01T02:00:00Z' });
  const runs = [old, now];
  const tonight = tonightRuns(runs, [], { startedAt: Date.parse('2026-01-01T00:00:00Z') });
  assert.deepEqual(tonight, [now]);
  const facts = nightFacts(tonight);
  assert.deepEqual(facts, { workedMs: 3_600_000, crashes: 0, resumed: 0 });
  const stats = { cases: 1, solved: 1, unsolved: 0, stopped: 0, running: 0 };
  assert.equal(nightSentence(stats, facts), 'The crew worked 1 case for 1h: 1 solved, 0 unsolved. No crashes.');
  assert.equal(nightFacts(runs).crashes, 2, 'all nights would count the old crashes');
});

test('oneLine keeps # inside words and entities, and strips markers that start a line or wrap words', () => {
  const reason = (summary) => needsYou([{ run: run('b', 'solved'), state: { secondOpinion: { verdict: 'BROKEN', summary } } }])[0].reason;
  assert.equal(reason('fails on &#38; and C# and issue#12'), 'fails on &#38; and C# and issue#12');
  assert.equal(reason('## Heading\n> quoted **bold** _it_ `code` snake_case_name'), 'Heading quoted bold it code snake_case_name');
});

test('killLog lists each crash with its case and totals them', () => {
  const crash = (stoppedAt, resumedAt, fromSuperstep) => ({ stoppedAt, resumedAt, fromSuperstep });
  const runs = [
    run('b', 'solved', { crashes: [crash('2026-01-01T03:00:00Z', '2026-01-01T03:02:00Z', 4)] }),
    run('a', 'solved', { crashes: [crash('2026-01-01T01:00:00Z', '2026-01-01T01:00:30Z', 2)] }),
  ];
  const { kills, total } = killLog(runs);
  assert.deepEqual(kills.map((k) => [k.caseId, k.downMs, k.fromSuperstep]), [['a', 30000, 2], ['b', 120000, 4]]);
  assert.equal(total, '2 kills, 2 resumed, no finished work repeated.');
  assert.equal(killLog([run('a', 'solved')]).total, 'No kills tonight.');
  assert.match(killLog([run('a', 'solved', { crashes: [crash('2026-01-01T01:00:00Z', '2026-01-01T01:01:00Z', null)] }), run('b', 'interrupted')]).total, /2 kills, 1 resumed, 1 not resumed, 1 case started again from the beginning\./);
});

test('holdUp counts solved runs out of finished runs, worst cases first', () => {
  const runs = [run('a', 'solved'), run('b', 'solved'), run('b', 'unsolved'), run('b', 'running'), run('c', 'solved'), run('c', 'solved')];
  const { rows, total } = holdUp(runs);
  assert.deepEqual(rows.map((r) => [r.caseId, r.solved, r.finished]), [['b', 1, 2], ['a', 1, 1], ['c', 2, 2]]);
  assert.equal(total, '4 of 5 finished runs solved; 2 of 3 cases solved every time.');
  assert.equal(holdUp([]).total, 'No run has finished yet.');
});

test('tonightRuns keeps runs from the latest night start on, or all runs without one', () => {
  const at = (id, startedAt) => ({ ...run(id, 'solved'), startedAt });
  const runs = [at('old', '2026-01-01T01:00:00Z'), at('mid', '2026-01-02T01:00:00Z'), at('new', '2026-01-03T01:00:00Z')];
  const ids = (list) => list.map((r) => r.caseId);
  assert.deepEqual(ids(tonightRuns(runs, [{ startedAt: '2026-01-02T00:00:00Z' }], undefined)), ['mid', 'new']);
  // shift started after the drill ended: a new night
  assert.deepEqual(ids(tonightRuns(runs, [{ startedAt: '2026-01-02T00:00:00Z', endedAt: '2026-01-02T12:00:00Z' }], { startedAt: Date.parse('2026-01-03T00:00:00Z') })), ['new']);
  // shift started inside a running drill (restart after a kill): the drill's start counts
  assert.deepEqual(ids(tonightRuns(runs, [{ startedAt: '2026-01-02T00:00:00Z' }], { startedAt: Date.parse('2026-01-03T00:00:00Z') })), ['mid', 'new']);
  // shift inside an ended drill: the drill's start counts
  assert.deepEqual(ids(tonightRuns(runs, [{ startedAt: '2026-01-01T12:00:00Z', endedAt: '2026-01-03T12:00:00Z' }], { startedAt: Date.parse('2026-01-03T00:00:00Z') })), ['mid', 'new']);
  // the latest drill wins, whatever the order
  assert.deepEqual(ids(tonightRuns(runs, [{ startedAt: '2026-01-03T00:00:00Z' }, { startedAt: '2026-01-01T00:00:00Z' }], undefined)), ['new']);
  assert.deepEqual(ids(tonightRuns(runs, [], { startedAt: Date.parse('2026-01-02T01:00:00Z') })), ['mid', 'new']);
  assert.equal(tonightRuns(runs, [], undefined), runs);
});

test('reportHtml shows the three new sections after the header, scrubs home folders and has no script', () => {
  const crashRun = run('a', 'solved', { crashes: [{ stoppedAt: '2026-01-01T01:00:00Z', resumedAt: '2026-01-01T01:01:00Z', fromSuperstep: 3 }] });
  const html = reportHtml({
    title: 'T', shift: 's', sentence: 'x.', numbers: [], columns: ['Case', 'Status'], numeric: [], rows: [], wrong: [], made: 'now',
    needs: needsYou([{ run: run('z', 'unsolved', { reason: 'failed in /Users/bob/work <b>' }), state: {} }]),
    nightKills: killLog([crashRun]),
    holds: holdUp([crashRun]),
  });
  const at = (text) => html.indexOf(text);
  assert.ok(at('</header>') < at('Needs you this morning') && at('Needs you this morning') < at('Pull the plug') && at('Pull the plug') < at('Did the fixes hold up?') && at('Did the fixes hold up?') < at('The night in numbers'));
  assert.match(html, /look at the reason/);
  assert.doesNotMatch(html, /bob|<b>|<script/);
  assert.match(html, /1 kill, 1 resumed, no finished work repeated\./);
  assert.match(html, /1 of 1 solved/);
  assert.match(reportHtml({ title: 'T', shift: '', sentence: '', numbers: [], columns: [], numeric: [], rows: [], wrong: [], made: '' }), /Nothing needs you this morning\./);
});
