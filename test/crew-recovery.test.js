// Two things that go wrong on a real night: the model is down for a while, and the power goes off
// while a log line is being written. The next nightly run must carry on from both.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeJsonAtomic } from '../src/crew/files.js';
import { appendEvent, verifyLog } from '../src/crew/log.js';
import { nightly, runCase, runPaths, runsOfCase } from '../src/crew/workflow.js';
import { makeWorld } from './helpers/synthetic.js';

const readLog = (path) => readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

function twoLines() {
  const path = join(mkdtempSync(join(tmpdir(), 'log-test-')), 'run.jsonl');
  appendEvent(path, 'one', {});
  appendEvent(path, 'two', {});
  return path;
}

describe('a log that was cut off', () => {
  it('goes on after half a line, and says what was dropped', () => {
    const path = twoLines();
    appendFileSync(path, '{"seq":2,"ts":"20');
    appendEvent(path, 'run.resumed', { runId: 'x' });
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 3 });
    assert.deepStrictEqual(readLog(path)[2].data, { runId: 'x', droppedPartialLine: '{"seq":2,"ts":"20' });
  });

  it('goes on after empty bytes, which a power cut can leave at the end', () => {
    const path = twoLines();
    appendFileSync(path, Buffer.alloc(300));
    appendEvent(path, 'run.resumed', {});
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 3 });
  });

  it('keeps a whole line that only lost its line end', () => {
    const path = twoLines();
    writeFileSync(path, readFileSync(path, 'utf8').trimEnd());
    appendEvent(path, 'three', {});
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 3 });
    assert.deepStrictEqual(readLog(path).map((e) => e.event), ['one', 'two', 'three']);
  });

  it('starts again when the very first line was cut', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'log-test-')), 'run.jsonl');
    writeFileSync(path, '{"seq":0');
    appendEvent(path, 'run.resumed', {});
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 1 });
  });

  it('does not repair a changed line: that still shows as damage', () => {
    const path = twoLines();
    writeFileSync(path, readFileSync(path, 'utf8').replace('"one"', '"ONE"'));
    appendEvent(path, 'three', {});
    assert.strictEqual(verifyLog(path).line, 1);
  });

  it('lets nightly finish a run whose log was cut', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]));
    const runId = 'case-001-20261222190000';
    const paths = runPaths(w.root, runId);
    appendEvent(paths.log, 'run.started', { runId });
    appendFileSync(paths.log, '{"seq":1,"ts":"2026-');
    writeJsonAtomic(paths.state, { runId, caseId: 'case-001', carriedMs: 0, tirionRuns: 0, attempts: [], done: {} });
    const [result] = await nightly(cfg);
    assert.deepStrictEqual([result.runId, result.outcome], [runId, 'solved']);
    assert.ok(verifyLog(paths.log).ok);
  });
});

describe('a case that met a model outage', () => {
  it('is tried again by the next nightly run, and then not again', async () => {
    const w = await makeWorld();
    let clock = Date.now();
    const at = (plan) => ({ ...w.cfg(plan), now: () => (clock += 1000) });
    await assert.rejects(nightly(at(w.plan([{ exit: 75 }]))), /model unavailable/);
    const good = at(w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]));
    const [again] = await nightly(good);
    assert.strictEqual(again.outcome, 'solved');
    assert.strictEqual(runsOfCase(w.root, 'case-001').length, 2);
    assert.strictEqual((await nightly(good))[0].skipped, 'already finished');
  });

  it('is not tried again when it was solved before the outage', async () => {
    const w = await makeWorld();
    let clock = Date.now();
    const at = (plan) => ({ ...w.cfg(plan), now: () => (clock += 1000) });
    await runCase(at(w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }])), { caseId: 'case-001' });
    await runCase(at(w.plan([{ exit: 75 }])), { caseId: 'case-001' });
    assert.strictEqual((await nightly(at(w.plan([{}]))))[0].skipped, 'already finished');
  });
});
