import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyEvidence } from '../scripts/verify.js';
import { gateRun, restoreMain } from '../src/crew/gate-command.js';
import { verifyLog } from '../src/crew/log.js';
import { runCase, runPaths } from '../src/crew/workflow.js';
import { git } from '../src/util.js';
import { fakeGate, makeFork } from './helpers/fake-gate.js';
import { makeWorld } from './helpers/synthetic.js';

const HOLDS = { text: 'VERDICT: HOLDS' };

describe('the gate is off, and a check that is made later', () => {
  it('runs exactly the old steps without settings; the later check changes neither log nor state', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch, text: 'fixed' }, HOLDS]));
    const state = await runCase(cfg, { caseId: 'case-001' });
    const paths = runPaths(w.root, state.runId);
    const report = () => readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8');
    const files = () => [paths.log, paths.state].map((p) => readFileSync(p, 'utf8'));
    const before = files();
    const steps = before[0].split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === 'step.finished').map((e) => e.data.step);
    assert.deepStrictEqual(steps, ['intake', 'reproduce', 'bisect', 'treat-1', 'verify-1', 'second-opinion', 'report']);
    assert.doesNotMatch(before.join('') + report(), /gate/i);

    await assert.rejects(gateRun(cfg, state.runId), /the gate is off/);
    const fork = makeFork(w);
    const down = { ...cfg, gate: fakeGate(fork, { onCall: () => { throw new Error('no network'); } }).gate };
    assert.strictEqual((await gateRun(down, state.runId)).status, 'NOT_CHECKED');
    const fake = fakeGate(fork);
    const on = { ...cfg, gate: fake.gate };
    const gate = await gateRun(on, state.runId); // a run that could not be checked may be tried again
    assert.strictEqual(gate.status, 'PASSED');
    await assert.rejects(gateRun(on, state.runId), /already has a gate result: PASSED/);
    assert.deepStrictEqual(files(), before);
    assert.ok(verifyLog(join(w.root, 'runs', `${state.runId}-gate.jsonl`)).ok);
    assert.match(report(), /Result: \*\*PASSED\*\*/);
    const checked = verifyEvidence({ root: w.root, workspaces: w.workspaceRoot });
    assert.deepStrictEqual([checked.problems, checked.shifts, checked.cases[0].gate.status], [[], [], 'PASSED']);

    git(fork.url, ['update-ref', 'refs/heads/master', `${state.baseCommit}~1`]); // main is at an older case now
    assert.deepStrictEqual(await restoreMain(on), { commit: state.baseCommit, branch: 'master', moved: true });
    assert.strictEqual(fake.branch('master'), state.baseCommit);
  });

  it('says so and stops when the fix commit is not on this computer', async () => {
    const w = await makeWorld();
    const cfg = { ...w.cfg(w.plan([{ patch: w.patch }, HOLDS])) };
    const state = await runCase(cfg, { caseId: 'case-001' });
    const fake = fakeGate(makeFork(w));
    await assert.rejects(gateRun({ ...cfg, gate: fake.gate, workspaceRoot: join(w.tmp, 'elsewhere') }, state.runId), /is not on this computer/);
    assert.strictEqual(fake.prs().length, 0);
  });
});
