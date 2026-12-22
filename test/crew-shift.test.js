// Shift mode: two rounds, the deadline and robustness, with the fake Tirion and a fake clock.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLog } from '../src/crew/log.js';
import { treatPrompt } from '../src/crew/prompts.js';
import { nextOccurrence, notesFrom, shift } from '../src/crew/shift.js';
import { runsOfCase } from '../src/crew/workflow.js';
import { EXPECTED, FAKE_TIRION, makeWorld } from './helpers/synthetic.js';

const CREW = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'crew.js');
const MINUTE = 60_000;
const NOTES = 'Notes from the previous attempt';
const HOLDS = { text: 'VERDICT: HOLDS' };

// A copy of case-001 under another id; spec changes the case file.
function addCase(w, id, spec = {}) {
  cpSync(w.ws, join(w.workspaceRoot, id), { recursive: true });
  const first = JSON.parse(readFileSync(join(w.root, 'cases', 'case-001', 'case.json'), 'utf8'));
  mkdirSync(join(w.root, 'cases', id), { recursive: true });
  writeFileSync(join(w.root, 'cases', id, 'case.json'), JSON.stringify({ ...first, id, ...spec }));
}

// A clock that starts at 22:00 local time and moves on only when Tirion is called.
function fakeClock(cfg, planFile, minutesPerCall = 0) {
  const start = new Date(2026, 0, 1, 22, 0).getTime();
  const calls = () => (existsSync(`${planFile}.count`) ? readFileSync(`${planFile}.count`, 'utf8').split('\n').filter(Boolean).length : 0);
  return { ...cfg, now: () => start + calls() * minutesPerCall * MINUTE };
}

const lastPrompt = (planFile) => {
  const args = JSON.parse(readFileSync(`${planFile}.count.args`, 'utf8'));
  return args[args.indexOf('--prompt') + 1];
};

const shiftLog = (root, shiftId) =>
  readFileSync(join(root, 'runs', `${shiftId}.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const dataOf = (log, event) => log.filter((e) => e.event === event).map((e) => e.data);

describe('night shift', () => {
  it('gives only unsolved cases a second try, with notes, and never a third', async () => {
    const w = await makeWorld();
    addCase(w, 'case-002');
    addCase(w, 'case-003', { expectedOutput: '<p>X MARKS THE SPOT</p>\n' }); // cannot be reproduced
    assert.notStrictEqual(EXPECTED, '<p>X MARKS THE SPOT</p>\n');
    // case-001 is solved; every later call changes nothing.
    const plan = w.plan([{ patch: w.patch }, HOLDS, { text: 'an idea that did not work' }]);
    const cfg = fakeClock(w.cfg(plan), plan);
    const done = await shift(cfg, { until: '06:00' });

    assert.deepStrictEqual(done.totals, { cases: 3, solved: 1, unsolved: 1, stopped: 1, failed: 0, secondTries: 1, notStarted: 0 });
    assert.strictEqual(runsOfCase(w.root, 'case-001').length, 1);
    assert.strictEqual(runsOfCase(w.root, 'case-003').length, 1);
    const [second, first, ...more] = runsOfCase(w.root, 'case-002');
    assert.strictEqual(more.length, 0);
    assert.notStrictEqual(second.runId, first.runId, 'the same second must not reuse a run');
    assert.strictEqual(first.round, undefined);
    assert.strictEqual(second.round, 2);
    assert.strictEqual(second.previousRunId, first.runId);
    assert.strictEqual(second.tirionRuns, 3);

    const prompt = lastPrompt(plan);
    assert.ok(prompt.includes(NOTES));
    assert.match(prompt, /Last failed check:\nrepro test did not pass/);
    assert.match(prompt, /Attempt 3 said:\nan idea that did not work/);

    const log = shiftLog(w.root, done.shiftId);
    assert.ok(verifyLog(join(w.root, 'runs', `${done.shiftId}.jsonl`)).ok);
    assert.match(done.shiftId, /^shift-\d{14}$/);
    assert.strictEqual(dataOf(log, 'shift.started')[0].cases, 3);
    assert.deepStrictEqual(dataOf(log, 'shift.round').map((d) => [d.round, d.cases]), [[1, 3], [2, 1]]);
    assert.strictEqual(dataOf(log, 'shift.finished')[0].totals.secondTries, 1);

    const again = await shift(cfg, { until: '06:00' });
    assert.strictEqual(again.totals.cases, 0);
    assert.strictEqual(runsOfCase(w.root, 'case-002').length, 2);
  });

  it('starts no case when fewer than 35 minutes are left', async () => {
    const w = await makeWorld();
    addCase(w, 'case-002');
    addCase(w, 'case-003');
    const plan = w.plan([{ patch: w.patch }, HOLDS]);
    const done = await shift(fakeClock(w.cfg(plan), plan, 20), { until: '23:00' });
    // case-001 starts with 60 minutes left and finishes; then 20 are left.
    assert.strictEqual(done.totals.solved, 1);
    assert.strictEqual(done.totals.notStarted, 2);
    assert.strictEqual(runsOfCase(w.root, 'case-002').length, 0);
    const [deadline] = dataOf(shiftLog(w.root, done.shiftId), 'shift.deadline');
    assert.deepStrictEqual(deadline, { round: 1, minutesLeft: 20, notStarted: ['case-002', 'case-003'] });
  });

  it('does not start the second round after the deadline', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ text: 'no change' }]);
    const done = await shift(fakeClock(w.cfg(plan), plan, 9), { until: '22:40' });
    assert.strictEqual(done.totals.unsolved, 1);
    assert.strictEqual(done.totals.secondTries, 0);
    assert.strictEqual(runsOfCase(w.root, 'case-001').length, 1);
    const log = shiftLog(w.root, done.shiftId);
    assert.strictEqual(dataOf(log, 'shift.round').length, 1);
    assert.strictEqual(dataOf(log, 'shift.deadline')[0].round, 2);
  });

  it('logs a case that fails and moves on to the next one', async () => {
    const w = await makeWorld();
    addCase(w, 'case-002');
    rmSync(join(w.ws, 'node_modules'), { recursive: true });
    const plan = w.plan([{ patch: w.patch }, HOLDS]);
    const done = await shift(fakeClock(w.cfg(plan), plan), { until: '06:00' });
    assert.deepStrictEqual([done.totals.failed, done.totals.solved, done.totals.secondTries], [1, 1, 0]);
    const [failed] = dataOf(shiftLog(w.root, done.shiftId), 'shift.case_failed');
    assert.strictEqual(failed.caseId, 'case-001');
    assert.match(failed.error, /node_modules/);
  });

  it('stops when the model is unavailable and logs why', async () => {
    const w = await makeWorld();
    addCase(w, 'case-002');
    const plan = w.plan([{ exit: 75 }]);
    let stopped;
    await assert.rejects(shift(fakeClock(w.cfg(plan), plan), { until: '06:00' }), (error) => {
      stopped = error.shift;
      return /model unavailable/.test(error.message);
    });
    const log = shiftLog(w.root, stopped.shiftId);
    assert.strictEqual(dataOf(log, 'shift.stopped')[0].reason, 'model unavailable');
    assert.strictEqual(dataOf(log, 'shift.finished').length, 0);
    assert.strictEqual(runsOfCase(w.root, 'case-002').length, 0);
  });

  it('refuses to start while answers/ is readable', async () => {
    const w = await makeWorld();
    mkdirSync(join(w.root, 'answers'), { recursive: true });
    writeFileSync(join(w.root, 'answers', 'case-001.json'), '{}');
    await assert.rejects(shift(w.cfg(w.plan([{}])), { until: '06:00' }), /answers\/ can be read/);
    assert.ok(!existsSync(join(w.root, 'runs')));
  });

  it('runs from the command line', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch }, HOLDS]);
    const later = new Date(Date.now() + 120 * MINUTE).toTimeString().slice(0, 5);
    const flags = [`--root=${w.root}`, `--workspaces=${w.workspaceRoot}`, `--project=${w.projectFile}`, `--tirion=${process.execPath}`, `--tirion-arg=${FAKE_TIRION}`, '--tirion-arg=--plan', `--tirion-arg=${plan}`];
    const crew = (...args) => spawnSync(process.execPath, [CREW, ...args, ...flags], { encoding: 'utf8', timeout: 120_000 });
    const done = crew('nightly', '--until', later);
    assert.strictEqual(done.status, 0, done.stderr);
    assert.match(done.stdout, /1 cases worked: 1 solved/);
    const shiftId = readdirSync(join(w.root, 'runs')).find((n) => n.startsWith('shift-')).replace('.jsonl', '');
    assert.strictEqual(crew('verify-log', shiftId).status, 0);
    const bad = crew('nightly', '--until=25:00');
    assert.strictEqual(bad.status, 1);
    assert.match(bad.stderr, /HH:MM/);
    assert.strictEqual(crew('nightly', '--until').status, 1);
  });
});

describe('shift helpers', () => {
  it('--until means the next time the local clock shows it', () => {
    const at = (day, hour, minute) => new Date(2026, 0, day, hour, minute).getTime();
    assert.strictEqual(nextOccurrence('06:00', at(1, 22, 0)), at(2, 6, 0));
    assert.strictEqual(nextOccurrence('06:00', at(2, 5, 0)), at(2, 6, 0));
    assert.strictEqual(nextOccurrence('06:00', at(2, 6, 0)), at(3, 6, 0));
    for (const bad of ['', '6', '24:00', '06:60', 'soon', undefined]) assert.throws(() => nextOccurrence(bad, at(1, 0, 0)), /HH:MM/);
  });

  it('keeps the notes short and leaves them out of a first try', () => {
    const notes = notesFrom({ feedback: 'f'.repeat(4000), attempts: [{ attempt: 1, summary: 's'.repeat(4000) }] });
    assert.strictEqual(notes.match(/f{100,}/)[0].length, 1500);
    assert.strictEqual(notes.match(/s{100,}/)[0].length, 600);
    assert.strictEqual(notesFrom({ attempts: [] }), undefined);
    assert.ok(!treatPrompt({ spec: { options: {} }, project: { build: ['b'] } }).includes(NOTES));
  });
});
