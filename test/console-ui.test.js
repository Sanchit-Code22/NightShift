// The pure parts of the console's frontend: step strips, status and Markdown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown, reportDiff } from '../src/ui/public/js/markdown.js';
import { formatMs, liveBoard, parseRoute, representativeRun, resumedAfterCrash, resumeNote, retryCounts, runStatus, statusLine, stepStrip } from '../src/ui/public/js/model.js';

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
  assert.equal(resumedAfterCrash([ev('run.started'), ev('run.resumed')]), true);
  assert.equal(resumedAfterCrash([ev('run.finished'), ev('run.resumed')]), false);
  assert.equal(resumedAfterCrash([ev('run.started')]), false);
  assert.equal(resumeNote(ev('run.resumed', { fromSuperstep: 3 })), 'crew restarted from checkpoint (superstep 3); finished steps were not repeated');
  assert.match(resumeNote(ev('run.resumed', { fromSuperstep: null })), /no checkpoint yet/);
});

test('cases without a run wait in the queue, #/morning is the report, times are compact', () => {
  const board = liveBoard([{ id: 'case-001' }, { id: 'case-002' }], [{ caseId: 'case-002', runId: 'case-002-1', outcome: 'solved' }]);
  assert.deepEqual(board.strips.map((s) => s.id), ['case-002']);
  assert.deepEqual(board.queue, ['case-001']);
  assert.deepEqual(parseRoute('#/morning'), { name: 'report' });
  assert.deepEqual(parseRoute('#/report'), { name: 'report' });
  assert.deepEqual(parseRoute(''), { name: 'live' });
  assert.equal(formatMs(252_000), '4m 12s');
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
  const run = { caseId: 'case-007', step: 'treat-2', tirion: { role: 'treat' } };
  assert.equal(statusLine(run), 'Tirion is working on case-007, attempt 2');
  const runs = [
    { runId: 'case-007-2', outcome: 'interrupted' },
    { runId: 'case-007-1', outcome: 'solved' },
  ];
  assert.equal(representativeRun(runs).runId, 'case-007-1');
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
