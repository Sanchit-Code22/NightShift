// The pure parts of the console's frontend: step strips, status and Markdown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown, reportDiff } from '../src/ui/public/js/markdown.js';
import { representativeRun, retryCounts, runStatus, statusLine, stepStrip } from '../src/ui/public/js/model.js';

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
