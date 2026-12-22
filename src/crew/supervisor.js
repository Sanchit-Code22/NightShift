// "shift": runs "nightly --until" as a child, kills it at random times and starts it again.
// Everything it does goes into its own hash-chained log, runs/supervisor-<stamp>.jsonl.
//
// The child runs in a process group of its own, and only that group is ever signalled.
// Tirion has its own group (see tirion-guard.js) and dies because its crew died.
import { spawn } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isRunId, isShiftId } from './ids.js';
import { appendEvent } from './log.js';
import { assertNothingReadable } from './seal.js';
import { nextOccurrence } from './shift.js';
import { stampedId } from './workflow.js';

const CREW = fileURLToPath(new URL('../crew.js', import.meta.url));
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const TIMING = {
  leadMs: 20 * MINUTE, // no kill in the first 20 minutes
  tailMs: 45 * MINUTE, // nor in the last 45
  gapMs: 30 * MINUTE, // between two kills
  restartMs: 30_000,
  crashMs: 60_000,
  healthyMs: 10 * MINUTE, // a child that ran this long breaks a row of failures
  resumeMs: 2 * MINUTE, // how long to wait for the resumed run to show up
  pollMs: 200,
};

// A whole number from 0 to max (inclusive): from the seed when there is one, else from crypto.
const picker = (seed) => (max, i) => {
  if (seed === undefined) return randomInt(max + 1);
  return createHash('sha256').update(`${seed}:${i}`).digest().readUIntBE(0, 6) % (max + 1);
};

// N times between start+lead and end-tail, at least gap apart.
export function armKills({ start, end, kills, seed, timing = TIMING }) {
  if (kills === 0) return [];
  const from = start + timing.leadMs;
  const free = Math.floor(end - timing.tailMs - from - (kills - 1) * timing.gapMs);
  if (free < 0) {
    const minutes = Math.ceil((timing.leadMs + timing.tailMs + (kills - 1) * timing.gapMs) / MINUTE);
    throw new Error(`${kills} kill(s) need at least ${minutes} minutes until --until; use a later time or fewer kills`);
  }
  const pick = picker(seed);
  const offsets = Array.from({ length: kills }, (_, i) => pick(free, i)).sort((a, b) => a - b);
  return offsets.map((offset, i) => from + offset + i * timing.gapMs);
}

// The complete lines of every case log: Map of run id to parsed events.
function caseLogs(root) {
  const dir = join(root, 'runs');
  const logs = new Map();
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    const runId = name.slice(0, -'.jsonl'.length);
    if (!name.endsWith('.jsonl') || !isRunId(runId)) continue;
    const lines = readFileSync(join(dir, name), 'utf8').split('\n').slice(0, -1).filter(Boolean);
    logs.set(runId, lines.map((line) => JSON.parse(line)));
  }
  return logs;
}

// What the crew is doing, read from the newest case log.
export function whatIsRunning(root) {
  const newest = [...caseLogs(root)].filter(([, events]) => events.length > 0).sort(([, a], [, b]) => a.at(-1).ts.localeCompare(b.at(-1).ts)).at(-1);
  if (!newest || ['run.finished', 'run.failed'].includes(newest[1].at(-1).event)) return { runId: null, step: null, midTirion: false };
  const [runId, events] = newest;
  // Only what happened since the run was last started or resumed.
  const current = events.slice(Math.max(0, events.findLastIndex((e) => e.event === 'run.started' || e.event === 'run.resumed')));
  return {
    runId,
    step: events.findLast((e) => e.event === 'step.started')?.data.step ?? null,
    midTirion: current.findLastIndex((e) => e.event === 'tirion.started') > current.findLastIndex((e) => e.event === 'tirion.finished'),
  };
}

const lineCounts = (root) => new Map([...caseLogs(root)].map(([runId, events]) => [runId, events.length]));

// The first case log line written after "before" was taken.
function firstNewLine(root, before) {
  const added = [...caseLogs(root)].flatMap(([runId, events]) => events.slice(before.get(runId) ?? 0, (before.get(runId) ?? 0) + 1).map((entry) => ({ runId, entry })));
  return added.sort((a, b) => a.entry.ts.localeCompare(b.entry.ts))[0];
}

const shiftLogs = (root) => (existsSync(join(root, 'runs')) ? readdirSync(join(root, 'runs')) : []).filter((n) => n.endsWith('.jsonl') && isShiftId(n.slice(0, -'.jsonl'.length)));

function startChild(cfg, args) {
  const child = spawn(process.execPath, [CREW, ...args], { cwd: cfg.root, detached: true, stdio: 'inherit' });
  const run = { pid: child.pid, running: true, startedAt: cfg.now() };
  run.exited = new Promise((resolve) => {
    const done = (code, signal) => {
      run.running = false;
      resolve({ code, signal });
    };
    child.once('exit', done);
    child.once('error', () => done(127, null));
  });
  // Only ever the child's own group. Not after it exited: the number could be someone else's by then.
  run.kill = () => {
    if (!run.running || run.pid === undefined) return;
    try {
      process.kill(-run.pid, 'SIGKILL');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };
  return run;
}

// The shift log the child created, or null when it ended (or took too long) without one.
async function newShiftLog(root, child, known, timing) {
  for (let waited = 0; waited <= 30_000; waited += timing.pollMs) {
    const name = shiftLogs(root).find((n) => !known.has(n));
    if (name) return `runs/${name}`;
    if (!child.running) break;
    await sleep(timing.pollMs);
  }
  return null;
}

// After a restart: did the crew take up the run it was killed in?
async function checkResume(cfg, log, child, { killed, before }, timing) {
  let line;
  for (let waited = 0; waited <= timing.resumeMs; waited += timing.pollMs) {
    const ended = !child.running;
    line = firstNewLine(cfg.root, before);
    if (line || ended) break;
    await sleep(timing.pollMs);
  }
  if (!killed.runId) {
    log('drill.resumed', { runId: null, step: null, note: 'no run was in progress at the kill' });
    return false;
  }
  const resumed = line?.runId === killed.runId && line.entry.event === 'run.resumed' && Number.isInteger(line.entry.data.fromSuperstep);
  log(resumed ? 'drill.resumed' : 'drill.resume-missing', { runId: killed.runId, step: killed.step, fromSuperstep: line?.entry.data.fromSuperstep ?? null });
  return resumed;
}

// Resolves with { kind } for whatever comes first: the child ends, the next kill is due, or time is up.
async function nextThing(cfg, child, { kill, end, waitForKill }) {
  const abort = new AbortController();
  const timer = (ms, kind) => sleep(Math.max(0, ms), { kind }, { signal: abort.signal });
  const waits = [child.exited.then((exit) => ({ kind: 'exit', ...exit })), timer(end - cfg.now(), 'deadline')];
  if (kill !== undefined) waits.push(waitForKill(kill, abort.signal).then(() => ({ kind: 'kill' })));
  try {
    return await Promise.race(waits);
  } finally {
    abort.abort();
    for (const wait of waits) wait.catch(() => {});
  }
}

// deps (for tests): timing, arm(options) for the kill times, waitForKill(time, signal).
export async function supervise(cfg, { until, kills, seed, passFlags = [] }, deps = {}) {
  const timing = { ...TIMING, ...deps.timing };
  const waitForKill = deps.waitForKill ?? ((time, signal) => sleep(Math.max(0, time - cfg.now()), undefined, { signal }));
  const start = cfg.now();
  const end = nextOccurrence(until, start);
  if (!cfg.allowReadable) assertNothingReadable(cfg.root);
  const times = (deps.arm ?? armKills)({ start, end, kills, seed, timing });

  const supervisorId = stampedId('supervisor', start, (id) => existsSync(join(cfg.root, 'runs', `${id}.jsonl`)));
  const path = join(cfg.root, 'runs', `${supervisorId}.jsonl`);
  const log = (event, data) => appendEvent(path, event, data, () => new Date(cfg.now()));
  // Before any work: the kill times are on record and cannot be picked to suit the night.
  log('drill.armed', { times: times.map((t) => new Date(t).toISOString()), seed: seed ?? null, until: new Date(end).toISOString(), untilLocal: until });

  let child;
  const interrupt = (signal) => {
    log('supervisor.interrupted', { signal });
    child?.kill();
    process.exit(130);
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const signal of signals) process.on(signal, interrupt);

  const done = { supervisorId, kills: 0, resumes: 0, stopped: false, shiftLogs: [] };
  let recheck = false;
  let failures = 0;
  let failedCasesRetried = false;
  let pending; // the kill that the next child has to recover from
  let next = 0;

  // False when the supervisor has nothing left to do.
  const afterExit = async ({ code, signal }) => {
    // Exit 2: the shift completed but some cases had an error. One retry, then carry on.
    if (code === 0 || (code === 2 && failedCasesRetried)) {
      if (recheck || cfg.now() >= end) return false;
      log('supervisor.idle', { code });
      recheck = true;
      failures = 0;
      failedCasesRetried = false;
      return true;
    }
    failures = cfg.now() - child.startedAt >= timing.healthyMs ? 1 : failures + 1;
    failedCasesRetried ||= code === 2;
    log('child.crashed', { code, signal, failures });
    if (failures >= 2) {
      log('supervisor.stopped', { reason: 'the crew failed twice in a row', code, signal });
      done.stopped = true;
      return false;
    }
    await sleep(timing.crashMs);
    return true;
  };

  try {
    while (cfg.now() < end) {
      const known = new Set(shiftLogs(cfg.root));
      const before = lineCounts(cfg.root);
      const args = ['nightly', `--until=${until}`, ...(recheck ? ['--recheck'] : []), ...passFlags];
      if (pending) log('child.restarted', { args: args.slice(0, args.length - passFlags.length) });
      child = startChild(cfg, args);
      const shiftLog = await newShiftLog(cfg.root, child, known, timing);
      if (shiftLog) done.shiftLogs.push(shiftLog);
      log('child.started', { pid: child.pid ?? null, shiftLog, recheck });
      if (pending) {
        if (await checkResume(cfg, log, child, { killed: pending, before }, timing)) done.resumes += 1;
        pending = undefined;
      }
      const what = await nextThing(cfg, child, { kill: times[next], end, waitForKill });
      if (what.kind === 'exit') {
        if (!(await afterExit(what))) break;
      } else if (what.kind === 'kill') {
        next += 1;
        if (!child.running) {
          await afterExit(await child.exited);
          continue;
        }
        pending = whatIsRunning(cfg.root);
        log('drill.kill', { pid: child.pid, ...pending });
        child.kill();
        await child.exited;
        done.kills += 1;
        await sleep(timing.restartMs);
      } else {
        log('child.stopped', { reason: 'it is --until', pid: child.pid });
        child.kill();
        await child.exited;
        break;
      }
    }
  } finally {
    child?.kill();
    for (const signal of signals) process.off(signal, interrupt);
  }
  done.hours = Number(((cfg.now() - start) / HOUR).toFixed(2));
  log('supervisor.finished', { hours: done.hours, kills: done.kills, resumes: done.resumes, shiftLogs: done.shiftLogs });
  return done;
}
