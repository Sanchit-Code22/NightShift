// Crash drills: kills in every step, then resume; re-checks; the supervisor. Fake Tirion only.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from '../src/crew/files.js';
import { isSupervisorId } from '../src/crew/ids.js';
import { appendEvent, verifyLog } from '../src/crew/log.js';
import { shift } from '../src/crew/shift.js';
import { armKills, supervise, TIMING } from '../src/crew/supervisor.js';
import { runCase, runPaths, runsOfCase } from '../src/crew/workflow.js';
import { git } from '../src/util.js';
import { FAKE_TIRION, makeWorld } from './helpers/synthetic.js';

const CREW = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'crew.js');
const MINUTE = 60_000;
const HOLDS = { text: 'VERDICT: HOLDS' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const events = (path) => readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const inHours = (hours) => new Date(Date.now() + hours * 60 * MINUTE).toTimeString().slice(0, 5);
const flagsFor = (w, plan) => [`--root=${w.root}`, `--workspaces=${w.workspaceRoot}`, `--project=${w.projectFile}`, `--tirion=${FAKE_TIRION}`, '--tirion-arg=--plan', `--tirion-arg=${plan}`];

async function waitFor(check, what) {
  for (let waited = 0; !check(); waited += 50) {
    assert.ok(waited < 60_000, `never happened: ${what}`);
    await sleep(50);
  }
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// Kills itself (the whole crew process group) when the given step starts, after leaving
// behind what a real kill can leave: a git lock, a dirty tree and a bisect in progress.
function killingRunner(w, plan, step) {
  const file = join(w.tmp, 'kill-runner.mjs');
  const lib = (name) => new URL(`../src/${name}`, import.meta.url).href;
  writeFileSync(
    file,
    `import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { runCase } from '${lib('crew/workflow.js')}';
import { git } from '${lib('util.js')}';
import project from '${w.projectUrl}';
const ws = ${JSON.stringify(w.ws)};
let steps = 0;
const cfg = ${JSON.stringify({ ...w.cfg(plan), project: undefined })};
cfg.project = project;
cfg.now = () => {
  const log = readLog();
  if (log.includes('"step.started","data":{"step":"${step}"}')) {
    if (++steps === 3) {
      git(ws, ['bisect', 'start']);
      appendFileSync(ws + '/src/marked.js', 'half an edit');
      writeFileSync(ws + '/.git/index.lock', '');
      process.kill(process.pid, 'SIGKILL');
    }
  }
  return Date.now();
};
function readLog() {
  const dir = ${JSON.stringify(join(w.root, 'runs'))};
  if (!existsSync(dir)) return '';
  return readdirSync(dir).filter((n) => n.endsWith('.jsonl')).map((n) => readFileSync(dir + '/' + n, 'utf8')).join('');
}
await runCase(cfg, { caseId: 'case-001' });
`,
  );
  return file;
}

describe('a kill in each step, then resume', () => {
  for (const step of ['intake', 'reproduce', 'bisect', 'treat-1', 'verify-1', 'second-opinion', 'report']) {
    it(`finishes the run after a kill in ${step}`, async () => {
      const w = await makeWorld();
      const plan = w.plan([{ patch: w.patch }, HOLDS]);
      const child = spawn(process.execPath, [killingRunner(w, plan, step)], { detached: true, stdio: 'ignore' });
      const signal = await new Promise((resolve) => child.once('exit', (_, s) => resolve(s)));
      assert.strictEqual(signal, 'SIGKILL');

      const [run] = runsOfCase(w.root, 'case-001');
      assert.strictEqual(run.running?.step, step);
      const state = await runCase(w.cfg(plan), { caseId: 'case-001', resume: run.runId });
      assert.strictEqual(state.error, undefined);
      assert.strictEqual(state.outcome, 'solved');
      assert.strictEqual(state.secondOpinion.verdict, 'HOLDS');
      assert.ok(state.tirionRuns <= 2, `interrupted calls are not counted (${state.tirionRuns})`);
      const paths = runPaths(w.root, run.runId);
      assert.ok(verifyLog(paths.log).ok);
      assert.strictEqual(events(paths.log).at(-1).event, 'run.finished');
      assert.ok(!existsSync(join(w.ws, '.git', 'BISECT_LOG')));
    });
  }

  it('does not count an interrupted Tirion call and logs it', async () => {
    const w = await makeWorld();
    const marker = join(w.tmp, 'marker');
    const plan = w.plan([{ marker, sleepMs: 30_000 }, { patch: w.patch }, HOLDS]);
    const child = spawn(process.execPath, [CREW, 'run', 'case-001', ...flagsFor(w, plan)], { detached: true, stdio: 'ignore' });
    await waitFor(() => existsSync(marker), 'the treat call');
    await sleep(100);
    process.kill(-child.pid, 'SIGKILL'); // only the crew's group
    const tirion = Number(readFileSync(marker, 'utf8'));
    await waitFor(() => !alive(tirion), 'Tirion dying with its crew');

    const [run] = runsOfCase(w.root, 'case-001');
    const state = await runCase(w.cfg(plan), { caseId: 'case-001', resume: run.runId });
    assert.strictEqual(state.tirionRuns, 2);
    const log = events(runPaths(w.root, run.runId).log);
    assert.deepStrictEqual(log.find((e) => e.event === 'attempt.interrupted').data, { step: 'treat-1', tirionRunsNotCounted: 1 });
  });

  it('cuts off a half-written log line before appending', async () => {
    const w = await makeWorld();
    const path = join(w.tmp, 'torn.jsonl');
    appendEvent(path, 'one');
    appendFileSync(path, '{"seq":1,"ts"');
    appendEvent(path, 'two');
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 2 });
  });
});

describe('re-check pass', () => {
  it('runs each solved case once more per pass and keeps the first report', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch }, HOLDS, { text: 'nothing' }]);
    const base = w.cfg(plan);
    const cfg = { ...base, limits: { ...base.limits, recheckPasses: 1 } };
    await shift(cfg, { until: inHours(3) });
    const report = readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8');

    const done = await shift(cfg, { until: inHours(3), recheck: true });
    const [again, first] = runsOfCase(w.root, 'case-001');
    assert.deepStrictEqual([again.round, again.previousRunId, again.outcome], ['recheck', first.runId, 'unsolved']);
    assert.strictEqual(done.totals.cases, 1);
    assert.strictEqual(readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8'), report);
    assert.ok(existsSync(join(w.root, 'reports', 'case-001-recheck-1.md')));

    assert.strictEqual((await shift(cfg, { until: inHours(3), recheck: true })).totals.cases, 0);
    // A failed re-check is no reason for a second try.
    assert.strictEqual((await shift(cfg, { until: inHours(3) })).totals.cases, 0);
  });

  it('starts no re-check with fewer than 35 minutes left', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch }, HOLDS]));
    await shift(cfg, { until: inHours(3) });
    const done = await shift(cfg, { until: inHours(0.5), recheck: true });
    assert.deepStrictEqual([done.totals.cases, done.totals.notStarted], [0, 1]);
  });
});

describe('arming the kills', () => {
  const start = 0;
  const end = 6 * 60 * MINUTE;

  it('keeps the times in the window and apart, and repeats them for a seed', () => {
    for (const seed of [undefined, 'abc', '7']) {
      const times = armKills({ start, end, kills: 5, seed });
      assert.strictEqual(times.length, 5);
      assert.ok(times[0] >= TIMING.leadMs && times.at(-1) <= end - TIMING.tailMs);
      for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= TIMING.gapMs);
    }
    assert.deepStrictEqual(armKills({ start, end, kills: 3, seed: 's' }), armKills({ start, end, kills: 3, seed: 's' }));
    assert.deepStrictEqual(armKills({ start, end, kills: 0 }), []);
  });

  it('refuses more kills than fit', () => {
    assert.throws(() => armKills({ start, end: 90 * MINUTE, kills: 3 }), /at least 125 minutes/);
  });
});

describe('supervisor', () => {
  const quick = { restartMs: 100, crashMs: 100, pollMs: 50 };
  const supervisorLog = (w) => join(w.root, 'runs', readdirSync(join(w.root, 'runs')).find((n) => isSupervisorId(n.replace('.jsonl', ''))));

  it('kills the crew mid-Tirion, restarts it, sees the resume and then re-checks', async () => {
    const w = await makeWorld();
    const marker = join(w.tmp, 'marker');
    const plan = w.plan([{ marker, sleepMs: 30_000 }, { patch: w.patch }, HOLDS, { patch: w.patch }, HOLDS]);
    const done = await supervise(
      w.cfg(plan),
      { until: inHours(3), kills: 1, passFlags: flagsFor(w, plan) },
      { timing: quick, arm: () => [Date.now()], waitForKill: () => waitFor(() => existsSync(marker), 'the treat call').then(() => sleep(200)) },
    );
    assert.deepStrictEqual([done.kills, done.resumes, done.stopped], [1, 1, false]);

    const path = supervisorLog(w);
    assert.ok(verifyLog(path).ok);
    const log = events(path);
    const names = log.map((e) => e.event);
    assert.deepStrictEqual(names, ['drill.armed', 'child.started', 'drill.kill', 'child.restarted', 'child.started', 'drill.resumed', 'supervisor.idle', 'child.started', 'supervisor.finished']);
    const [first, second] = runsOfCase(w.root, 'case-001').reverse();
    assert.deepStrictEqual(log[2].data, { pid: log[1].data.pid, runId: first.runId, step: 'treat-1', midTirion: true });
    assert.match(log[1].data.shiftLog, /^runs\/shift-\d{14}\.jsonl$/);
    assert.strictEqual(log[5].data.runId, first.runId);
    assert.ok(Number.isInteger(log[5].data.fromSuperstep));
    assert.strictEqual(second.round, 'recheck');
    assert.strictEqual(log.at(-1).data.shiftLogs.length, 3);
    assert.strictEqual(readJson(runPaths(w.root, first.runId).state).outcome, 'solved');
  });

  it('restarts a crashing crew once, then stops', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ exit: 75 }]);
    // The child cannot load its project file, so it exits with code 1 every time.
    const broken = flagsFor(w, plan).map((f) => (f.startsWith('--project=') ? `--project=${join(w.tmp, 'missing.mjs')}` : f));
    const done = await supervise(w.cfg(plan), { until: inHours(3), kills: 0, passFlags: broken }, { timing: quick });
    assert.strictEqual(done.stopped, true);
    const names = events(supervisorLog(w)).map((e) => e.event);
    assert.strictEqual(names.filter((n) => n === 'child.crashed').length, 2);
    assert.deepStrictEqual(names.slice(-2), ['supervisor.stopped', 'supervisor.finished']);
  });

  it('kills the crew and Tirion on Ctrl-C', async () => {
    const w = await makeWorld();
    const marker = join(w.tmp, 'marker');
    const plan = w.plan([{ marker, sleepMs: 30_000 }]);
    const child = spawn(process.execPath, [CREW, 'shift', `--until=${inHours(3)}`, '--kills', '0', ...flagsFor(w, plan)], { stdio: 'ignore' });
    await waitFor(() => existsSync(marker), 'the treat call');
    const pid = events(supervisorLog(w)).find((e) => e.event === 'child.started').data.pid;
    child.kill('SIGINT');
    assert.strictEqual(await new Promise((resolve) => child.once('exit', resolve)), 130);
    assert.strictEqual(events(supervisorLog(w)).at(-1).event, 'supervisor.interrupted');
    const tirion = Number(readFileSync(marker, 'utf8'));
    await waitFor(() => !alive(pid) && !alive(tirion), 'the crew and Tirion dying');
    git(w.ws, ['status']);
  });
});
