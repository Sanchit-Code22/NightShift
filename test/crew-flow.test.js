import { describe, it } from 'node:test';
import assert from 'node:assert';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../src/util.js';
import { readJson } from '../src/crew/files.js';
import { verifyLog } from '../src/crew/log.js';
import { nightly, runCase, runPaths } from '../src/crew/workflow.js';
import { makeWorld } from './helpers/synthetic.js';

const events = (root, runId) =>
  readFileSync(runPaths(root, runId).log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const count = (list, event, step) => list.filter((e) => e.event === event && e.data.step === step).length;

describe('crew workflow with a fake Tirion', () => {
  it('solves a case end to end and writes the report', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch, text: 'The parse function upper-cased input.' }, { text: 'Tried more inputs. VERDICT: HOLDS' }]));
    const state = await runCase(cfg, { caseId: 'case-001' });
    assert.strictEqual(state.error, undefined);
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.tirionRuns, 2);
    assert.strictEqual(state.timeOfDeath.commit, w.badCommit);
    assert.ok(state.timeOfDeath.verified);
    assert.deepStrictEqual(state.fix.changedFiles, ['src/marked.js']);
    const report = readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8');
    assert.match(report, /Confidence: \*\*100 \/ 100\*\*/);
    assert.match(report, /rewrite parse/);
    assert.match(report, /upper-cased input/);
    assert.ok(verifyLog(runPaths(w.root, state.runId).log).ok);
    const log = events(w.root, state.runId);
    assert.ok(log.every((e) => typeof e.ts === 'string'));
    assert.strictEqual(count(log, 'step.finished', 'report'), 1);
  });

  it('stops with a reason when the repro test already passes', async () => {
    const w = await makeWorld({ expected: '<p>X MARKS THE SPOT</p>\n' });
    const state = await runCase(w.cfg(w.plan([{}])), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'stopped');
    assert.match(state.reason, /already passes/);
    assert.strictEqual(state.tirionRuns, 0);
    assert.ok(existsSync(join(w.root, 'reports', 'case-001.md')));
  });

  it('retries with the failure, then marks unsolved after 2 retries', async () => {
    const w = await makeWorld();
    const state = await runCase(w.cfg(w.plan([{ text: 'I changed nothing' }])), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.match(state.reason, /after 2 retries/);
    assert.strictEqual(state.tirionRuns, 3);
    assert.strictEqual(state.attempts.length, 3);
    assert.match(state.feedback, /repro test did not pass/);
    assert.match(readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8'), /Confidence: \*\*0 \/ 100\*\*/);
  });

  it('solves on the second attempt after feedback', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ text: 'first try, no change' }, { patch: w.patch }, { text: 'VERDICT: HOLDS' }]));
    const state = await runCase(cfg, { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.attempts.length, 2);
    assert.match(readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8'), /Confidence: \*\*93/);
  });

  it('stops at the Tirion run limit before calling Tirion again', async () => {
    const w = await makeWorld();
    const state = await runCase(w.cfg(w.plan([{ text: 'nothing' }]), { tirionRuns: 1 }), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.match(state.reason, /limit of 1 Tirion runs/);
    assert.strictEqual(state.tirionRuns, 1);
  });

  it('stops at the wall clock limit before the first Tirion call', async () => {
    const w = await makeWorld();
    const state = await runCase(w.cfg(w.plan([{ patch: w.patch }]), { wallMs: 0 }), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.match(state.reason, /wall clock limit/);
    assert.strictEqual(state.tirionRuns, 0);
  });

  it('reverts and flags a second opinion that changes files', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch }, { edit: 'src/marked.js', text: 'VERDICT: HOLDS' }]));
    const state = await runCase(cfg, { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.ok(state.secondOpinion.modified);
    assert.strictEqual(git(w.ws, ['status', '--porcelain']).trim(), '');
    assert.strictEqual(git(w.ws, ['rev-parse', 'HEAD']).trim(), state.fix.commit);
    assert.match(readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8'), /FLAG: the second opinion changed files/);
  });

  it('refuses to start while answers/ is readable', async () => {
    const w = await makeWorld();
    mkdirSync(join(w.root, 'answers'), { recursive: true });
    writeFileSync(join(w.root, 'answers', 'case-001.json'), '{}');
    await assert.rejects(runCase(w.cfg(w.plan([{}])), { caseId: 'case-001' }), /answers\/ can be read/);
  });

  it('nightly skips finished cases and reports a case that fails to start', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]));
    await runCase(cfg, { caseId: 'case-001' });
    mkdirSync(join(w.root, 'cases', 'case-002'));
    writeFileSync(join(w.root, 'cases', 'case-002', 'case.json'), readFileSync(join(w.root, 'cases', 'case-001', 'case.json')));
    const results = await nightly(cfg);
    assert.strictEqual(results[0].skipped, 'already finished');
    assert.strictEqual(results[1].caseId, 'case-002');
    assert.match(results[1].error, /not a git repository|ENOENT|workspace/);
    assert.ok(readJson(runPaths(w.root, results[1].runId).state).error);
  });
});
