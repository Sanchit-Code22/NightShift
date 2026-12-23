import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLog } from '../src/crew/log.js';
import { runCase, runPaths } from '../src/crew/workflow.js';
import { fakeGate, makeFork } from './helpers/fake-gate.js';
import { makeWorld } from './helpers/synthetic.js';

const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'helpers', 'gate-child.js');

describe('a kill inside the gate, then resume', () => {
  for (const [name, crashAt, prsBefore] of [['after the push', 'pulls', 0], ['after the pull request was opened', 'opened', 1]]) {
    it(`${name}: there is one pull request, also when the settings are missing on resume`, async () => {
      const w = await makeWorld();
      const fork = makeFork(w);
      const cfg = w.cfg(w.plan([{ patch: w.patch, text: 'fixed' }, { text: 'VERDICT: HOLDS' }]));
      const child = spawnSync(process.execPath, [CHILD, JSON.stringify({ cfg, projectUrl: w.projectUrl, fork, crashAt })], { encoding: 'utf8', timeout: 600_000 });
      assert.strictEqual(child.error, undefined, 'the crew must die at the chosen point, not at the time limit of this test');
      assert.ok(child.status !== 0 && !child.stdout.includes('was not killed'), child.stderr);

      const runId = readdirSync(join(w.root, 'runs')).find((n) => n.endsWith('.jsonl')).replace('.jsonl', '');
      const fake = fakeGate(fork);
      assert.strictEqual(fake.prs().length, prsBefore);
      const pushed = fake.branch(`crew/${runId}`);

      // Only the fakes are given again, not the fork and the project: the run remembers its gate.
      const { fork: _fork, project: _project, ...tools } = fake.gate;
      const state = await runCase({ ...cfg, gate: tools }, { caseId: 'case-001', resume: runId });
      assert.deepStrictEqual([state.error, state.outcome, state.gate.status], [undefined, 'solved', 'PASSED']);
      assert.strictEqual(fake.prs().length, 1);
      assert.strictEqual(state.gate.sha, pushed, 'the same commit again');
      const { log } = runPaths(w.root, runId);
      assert.ok(verifyLog(log).ok);
      const events = readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
      const { pushed: again, opened } = events.find((e) => e.event === 'gate.published').data;
      assert.deepStrictEqual([again, opened], [false, prsBefore === 0]);
      assert.strictEqual(events.filter((e) => e.event === 'step.started' && e.data.step === 'treat-1').length, 1);
    });
  }
});
