// Fixes of review round 1: repro tampering, test tampering, committed logs, retries, --access.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PROJECT_ROOT } from '../src/config.js';
import { git } from '../src/util.js';
import { findTimeOfDeath } from '../src/crew/bisect.js';
import { connectionLost } from '../src/crew/steps.js';
import { nightly, runCase, runPaths } from '../src/crew/workflow.js';
import { makeWorld } from './helpers/synthetic.js';

const events = (root, runId) =>
  readFileSync(runPaths(root, runId).log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const TAMPER_CASE = { file: '.crew/case.json', from: '<p>x marks the spot</p>', to: '<p>X MARKS THE SPOT</p>' };
const TAMPER_REPRO = { file: '.crew/repro.mjs', text: 'process.exit(0);\n' };

describe('repro tampering', () => {
  it('verify still fails when Tirion edits .crew/case.json and .crew/repro.mjs', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ replaces: [TAMPER_CASE], writes: [TAMPER_REPRO], text: 'all fixed' }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.strictEqual(state.fix, undefined);
    assert.match(state.feedback, /repro test did not pass/);
  });

  it('bisect finds the time of death even if .crew was tampered with before', async () => {
    const w = await makeWorld();
    const spec = JSON.parse(readFileSync(join(w.root, 'cases', 'case-001', 'case.json'), 'utf8'));
    const base = git(w.ws, ['rev-parse', 'HEAD']).trim();
    mkdirSync(join(w.ws, '.crew'), { recursive: true });
    writeFileSync(join(w.ws, '.crew', 'repro.mjs'), 'process.exit(0);\n');
    writeFileSync(join(w.ws, '.crew', 'case.json'), '{}');
    const found = findTimeOfDeath({ project: w.cfg(w.plan([{}])).project, ws: w.ws, spec, base });
    assert.strictEqual(found.commit, w.badCommit);
    assert.ok(found.verified);
  });
});

describe('test tampering', () => {
  it('a fix that adds a file under test/ fails with "do not change test files"', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch, writes: [{ file: 'test/easy.test.js', text: 'process.exit(0);\n' }] }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.match(state.feedback, /do not change test files/);
    assert.strictEqual(state.tirionRuns, 3);
  });
});

describe('run logs in git', () => {
  const ignored = (path) => spawnSync('git', ['check-ignore', '-q', path], { cwd: PROJECT_ROOT }).status === 0;
  it('runs/<run-id>.jsonl is not ignored, bulky parts and secrets are', () => {
    assert.ok(!ignored('runs/case-001-20260101000000.jsonl'));
    assert.ok(ignored('runs/case-001-20260101000000/tirion/01-treat.json'));
    assert.ok(ignored('runs/case-001-20260101000000/checkpoints/latest.json'));
    for (const path of ['answers/case-001.json', 'answers.sealed', 'answers-2.sealed', 'work/marked/x.js', '.env']) assert.ok(ignored(path), path);
  });
});

describe('dropped model connection', () => {
  it('recognises the two failure shapes and nothing else', () => {
    assert.ok(connectionLost({ exitCode: 75, stdout: '', stderr: '' }));
    assert.ok(connectionLost({ exitCode: 1, stdout: '', stderr: 'Error: provider stream failed' }));
    assert.ok(!connectionLost({ exitCode: 1, stdout: '', stderr: 'something else' }));
    assert.ok(!connectionLost({ exitCode: 2, stdout: '', stderr: 'provider stream failed' }));
    assert.ok(!connectionLost({ exitCode: 0, stdout: '', stderr: '' }));
  });

  it('retries without counting the retries as Tirion runs, and logs each one', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ exit: 75 }, { exit: 1, stderr: 'provider stream failed' }, { patch: w.patch }, { text: 'VERDICT: HOLDS' }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.tirionRuns, 2);
    assert.strictEqual(events(w.root, state.runId).filter((e) => e.event === 'tirion.retry').length, 2);
  });

  it('ends as unsolved: model unavailable after 3 failed retries and does not try more', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ exit: 75 }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.strictEqual(state.reason, 'model unavailable');
    assert.strictEqual(state.tirionRuns, 1);
    assert.strictEqual(readFileSync(`${plan}.count`, 'utf8').split('\n').filter(Boolean).length, 4);
    assert.strictEqual(events(w.root, state.runId).filter((e) => e.event === 'tirion.retry').length, 3);
  });

  it('does not retry other failures', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ exit: 2, stderr: 'bad flag' }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.tirionRuns, 3); // three attempts, one call each
    assert.strictEqual(readFileSync(`${plan}.count`, 'utf8').split('\n').filter(Boolean).length, 3);
    assert.strictEqual(events(w.root, state.runId).filter((e) => e.event === 'tirion.retry').length, 0);
  });
});

describe('access level', () => {
  it('passes --access workspace to Tirion', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]);
    await runCase(w.cfg(plan), { caseId: 'case-001' });
    const args = JSON.parse(readFileSync(`${plan}.count.args`, 'utf8'));
    assert.strictEqual(args[args.indexOf('--access') + 1], 'workspace');
    assert.ok(!args.includes('--allow-network'));
  });
});

describe('provider / setup failure', () => {
  const PLAN = { exit: 1, stderr: 'error: This Claude plan is unavailable. Check the session\'s provider and try again.' };

  it('is recognised like a lost connection', () => {
    assert.ok(connectionLost({ exitCode: 1, stdout: '', stderr: PLAN.stderr }));
    assert.ok(connectionLost({ exitCode: 1, stdout: '', stderr: 'error: no provider is configured' }));
    assert.ok(!connectionLost({ exitCode: 2, stdout: '', stderr: PLAN.stderr }));
  });

  it('retries with the same waits, then ends as unsolved: model unavailable without using attempts', async () => {
    const w = await makeWorld();
    const plan = w.plan([PLAN]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'unsolved');
    assert.strictEqual(state.reason, 'model unavailable');
    assert.strictEqual(state.tirionRuns, 1);
    assert.strictEqual(readFileSync(`${plan}.count`, 'utf8').split('\n').filter(Boolean).length, 4);
    assert.strictEqual(events(w.root, state.runId).filter((e) => e.event === 'tirion.retry').length, 3);
  });

  it('recovers when the provider comes back during the retries', async () => {
    const w = await makeWorld();
    const plan = w.plan([PLAN, { patch: w.patch }, { text: 'VERDICT: HOLDS' }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.tirionRuns, 2);
  });

  it('makes nightly stop early with a clear error', async () => {
    const w = await makeWorld();
    mkdirSync(join(w.root, 'cases', 'case-002'), { recursive: true });
    writeFileSync(join(w.root, 'cases', 'case-002', 'case.json'), '{}');
    const plan = w.plan([PLAN]);
    await assert.rejects(nightly(w.cfg(plan)), (error) => {
      assert.match(error.message, /model unavailable/);
      assert.match(error.message, /1 case\(s\) not started/);
      assert.deepStrictEqual(error.results.map((r) => r.caseId), ['case-001']);
      return true;
    });
    assert.strictEqual(readFileSync(`${plan}.count`, 'utf8').split('\n').filter(Boolean).length, 4);
  });
});

describe('Tirion environment', () => {
  it('passes USER and LOGNAME but not other variables', async () => {
    const w = await makeWorld();
    process.env.CREW_TEST_SECRET = 'nope';
    const saved = { USER: process.env.USER, LOGNAME: process.env.LOGNAME };
    process.env.USER = 'crew-user';
    process.env.LOGNAME = 'crew-logname';
    try {
      const plan = w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]);
      await runCase(w.cfg(plan), { caseId: 'case-001' });
      assert.deepStrictEqual(JSON.parse(readFileSync(`${plan}.count.env`, 'utf8')), { USER: 'crew-user', LOGNAME: 'crew-logname', SECRET: null });
    } finally {
      delete process.env.CREW_TEST_SECRET;
      for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    }
  });
});
