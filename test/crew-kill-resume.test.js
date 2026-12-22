import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from '../src/crew/files.js';
import { verifyLog } from '../src/crew/log.js';
import { runPaths } from '../src/crew/workflow.js';
import { FAKE_TIRION, makeWorld } from './helpers/synthetic.js';

const CREW = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'crew.js');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function flagsFor(w, planFile) {
  return [`--root=${w.root}`, `--workspaces=${w.workspaceRoot}`, `--project=${w.projectFile}`, `--tirion=${FAKE_TIRION}`, '--tirion-arg=--plan', `--tirion-arg=${planFile}`];
}

describe('kill in the middle of a step, then resume', () => {
  it('continues from the last checkpoint without repeating finished steps', async () => {
    const w = await makeWorld();
    const marker = join(w.tmp, 'treat-started');
    // Call 0 (first treat) hangs after writing the marker and is killed. Later calls work.
    const planFile = w.plan([{ marker, sleepMs: 30_000 }, { patch: w.patch, text: 'fixed' }, { text: 'VERDICT: HOLDS' }]);
    const flags = flagsFor(w, planFile);

    const child = spawn(process.execPath, [CREW, 'run', 'case-001', ...flags], { detached: true, stdio: 'ignore' });
    for (let waited = 0; !existsSync(marker); waited += 50) {
      assert.ok(waited < 60_000, 'the crew never reached the treat step');
      await sleep(50);
    }
    process.kill(-child.pid, 'SIGKILL'); // the whole process group, Tirion included
    await new Promise((resolve) => child.once('exit', resolve));
    process.kill(Number(readFileSync(marker, 'utf8')), 'SIGKILL'); // the fake Tirion may have left its group

    const [runName] = readdirSync(join(w.root, 'runs')).filter((n) => n.endsWith('.jsonl'));
    const runId = runName.replace('.jsonl', '');
    const paths = runPaths(w.root, runId);
    const before = readJson(paths.state);
    assert.deepStrictEqual(Object.keys(before.done), ['intake', 'reproduce', 'bisect']);
    assert.strictEqual(readJson(paths.checkpoint).checkpoint.nextNodeIds[0], 'treat-1');
    assert.strictEqual(before.outcome, undefined);

    const resumed = spawnSync(process.execPath, [CREW, 'run', '--resume', runId, ...flags], { encoding: 'utf8', timeout: 120_000 });
    assert.strictEqual(resumed.status, 0, resumed.stderr);
    const after = readJson(paths.state);
    assert.strictEqual(after.outcome, 'solved');
    assert.strictEqual(after.tirionRuns, 2); // the killed call never finished, so it does not count

    const log = readFileSync(paths.log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const started = (step) => log.filter((e) => e.event === 'step.started' && e.data.step === step).length;
    assert.strictEqual(started('bisect'), 1, 'bisect must not run again');
    assert.strictEqual(started('treat-1'), 2, 'treat-1 runs again after the kill');
    assert.strictEqual(log.filter((e) => e.event === 'run.resumed').length, 1);
    assert.ok(verifyLog(paths.log).ok);
    const check = spawnSync(process.execPath, [CREW, 'verify-log', runId, ...flags], { encoding: 'utf8' });
    assert.strictEqual(check.status, 0);
  });
});
