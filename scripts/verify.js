#!/usr/bin/env node
// npm run verify: check every claim again from the files in runs/. No network and no API keys.
// It only reads the evidence. The one file it writes is docs/evidence-sha256.txt.
//
// Options: --root=DIR --workspaces=DIR (see src/crew.js)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJECT_ROOT, workspaceRoot } from '../src/config.js';
import { confidence } from '../src/crew/confidence.js';
import { readJson, writeFileAtomic } from '../src/crew/files.js';
import { lastResult } from '../src/crew/gate-result.js';
import { gateLogId, isGateLogId, isRunId, workspacePath } from '../src/crew/ids.js';
import { verifyLog } from '../src/crew/log.js';
import { run } from '../src/util.js';

export const GAP_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const FULL_SHIFT_HOURS = 6;
const COMMIT = /^[0-9a-f]{7,64}$/;
const ENDED = /\.(finished|failed)$/;
const EVIDENCE_DIRS = ['runs', 'reports'];
const NOT_EVIDENCE = /(\.tmp|\.DS_Store)$/;
const LIST_FILE = 'docs/evidence-sha256.txt';

// The lines of a log that can be read. verifyLog is what reports a damaged one.
function readEvents(path) {
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

// A damaged line can be valid JSON and still not be an event.
const isEvent = (e) => typeof e?.event === 'string' && !Number.isNaN(Date.parse(e.ts)) && typeof e.data === 'object' && e.data !== null;

// A resume is "run.resumed", or a start event that names the checkpoint it continues from.
// The supervisor's "drill.resumed" is about a resume that the case log already has, so it does not count again.
const isResume = (e) => (e.event.endsWith('.resumed') && !e.event.startsWith('drill.')) || (e.event.endsWith('.started') && Number.isInteger(e.data.fromSuperstep));

// Every resume in a log. It was a crash when the line before it was not an end (finished or failed).
export function findResumes(events, file) {
  return events.flatMap((e, i) => {
    if (i === 0 || !isResume(e)) return [];
    const before = events[i - 1];
    return [{ file, crashed: !ENDED.test(before.event), stoppedAt: before.ts, resumedAt: e.ts, fromSuperstep: e.data.fromSuperstep ?? null }];
  });
}

// Times with nothing logged for longer than GAP_MS. times: milliseconds, in any order.
export function findGaps(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return sorted.flatMap((to, i) => {
    const from = sorted[i - 1];
    return i > 0 && to - from > GAP_MS ? [{ from: new Date(from).toISOString(), to: new Date(to).toISOString(), ms: to - from }] : [];
  });
}

// Time from start to end in which at least one case was being worked on. The time between a crash and
// its resume does not count, and neither does waiting between cases.
export function workingMs(caseLogs, start, end) {
  const spans = caseLogs.flatMap(({ events }) => events.flatMap((e, i) => {
    if (i === 0 || isResume(e)) return [];
    const from = Math.max(start, Date.parse(events[i - 1].ts));
    const to = Math.min(end, Date.parse(e.ts));
    return to > from ? [[from, to]] : [];
  }));
  let total = 0;
  let covered = start;
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, to - Math.max(from, covered));
    covered = Math.max(covered, to);
  }
  return total;
}

// 'found' or 'missing'; 'not checked' when there is no workspace here or git cannot run.
function fixCommitStatus(workspaces, caseId, commit) {
  if (!COMMIT.test(commit ?? '')) return 'missing';
  if (!workspaces) return 'not checked';
  const ws = workspacePath(workspaces, caseId);
  if (!existsSync(join(ws, '.git'))) return 'not checked';
  const result = run('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd: ws });
  if (result.error) return 'not checked';
  return result.code === 0 ? 'found' : 'missing';
}

function outcomeOf(last) {
  if (last?.event === 'run.finished') return last.data.outcome;
  return last?.event === 'run.failed' ? 'error' : 'unfinished';
}

function readState(path) {
  try {
    return { state: readJson(path, undefined) };
  } catch {
    return { damaged: true };
  }
}

// The outcome comes from the hash-chained log; state.json has no chain, so it must agree with the log.
function checkCase(root, workspaces, { name, events }, laterGate) {
  const last = events.at(-1);
  const outcome = outcomeOf(last);
  const steps = (pattern) => events.filter((e) => e.event === 'step.finished' && pattern.test(e.data.step));
  const treated = steps(/^treat-\d+$/);
  const logged = lastResult(events);
  const gate = laterGate ?? logged;
  const row = { runId: name, caseId: name.slice(0, 'case-000'.length), outcome, attempts: treated.length, confidence: null, fixCommit: null, fixStatus: null, problems: [], ...(gate && { gate: { status: gate.status, prUrl: gate.prUrl ?? null } }) };
  if (last?.event !== 'run.finished') return row; // still open: its state may change at any moment
  const { state, damaged } = readState(join(root, 'runs', name, 'state.json'));
  if (!state) {
    row.problems.push(damaged ? 'state.json is not valid JSON' : 'state.json is missing');
    return row;
  }
  row.confidence = confidence(state).score;
  if (state.outcome !== outcome) row.problems.push(`state.json says ${state.outcome}, the log says ${outcome}`);
  if ((state.gate?.status ?? null) !== (logged?.status ?? null) || (state.gate?.sha ?? null) !== (logged?.sha ?? null)) row.problems.push('the gate result in state.json is not the one in the log');
  if (outcome !== 'solved') return row;
  row.fixCommit = state.fix?.commit ?? null;
  row.fixStatus = fixCommitStatus(workspaces, row.caseId, row.fixCommit);
  if (row.fixStatus === 'missing') row.problems.push('the fix commit does not exist');
  if (![...treated, ...steps(/^gate-fix$/)].some((e) => e.data.summary?.commit === row.fixCommit)) row.problems.push('the fix commit is not in the log');
  return row;
}

// Start, end, gaps and crashes of one shift. The crew's work is in the case logs, so their lines count too:
// a gap is a time when no log at all got a line.
function checkShift(shift, logs) {
  const start = Date.parse(shift.events[0].ts);
  const end = Date.parse(shift.events.at(-1).ts);
  const inShift = (ts) => Date.parse(ts) >= start && Date.parse(ts) <= end;
  const caseLogs = logs.filter((l) => isRunId(l.name));
  const finished = caseLogs.flatMap((l) => l.events).filter((e) => e.event === 'run.finished' && inShift(e.ts));
  const times = logs.flatMap((l) => l.events).filter((e) => inShift(e.ts)).map((e) => Date.parse(e.ts));
  return {
    file: shift.file,
    startedAt: shift.events[0].ts,
    endedAt: shift.events.at(-1).ts,
    hours: (end - start) / HOUR_MS,
    workingHours: workingMs(caseLogs, start, end) / HOUR_MS,
    casesFinished: finished.length,
    casesSolved: finished.filter((e) => e.data.outcome === 'solved').length,
    lastEvent: shift.events.at(-1).event,
    gaps: findGaps(times),
    resumes: logs.flatMap((l) => l.resumes).filter((r) => inShift(r.resumedAt)),
  };
}

function readLogs(root) {
  const dir = join(root, 'runs');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort((a, b) => a.localeCompare(b)).map((f) => {
    const events = readEvents(join(dir, f)).filter(isEvent);
    const file = `runs/${f}`;
    const chain = verifyLog(join(dir, f));
    return { file, name: f.slice(0, -'.jsonl'.length), events, chain: chain.lines === 0 ? { ok: false, line: 1, error: 'the log is empty' } : chain, resumes: findResumes(events, file) };
  });
}

// "<sha256>  <path>" for every evidence file: the format that "sha256sum -c" reads.
export function evidenceList(root) {
  const files = EVIDENCE_DIRS.filter((d) => existsSync(join(root, d))).flatMap((d) =>
    readdirSync(join(root, d), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !NOT_EVIDENCE.test(f.name))
      .map((f) => join(f.parentPath, f.name)));
  const prefix = resolve(root).length + 1;
  return files
    .map((f) => ({ full: f, path: resolve(f).slice(prefix).replaceAll('\\', '/') }))
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .map(({ full, path }) => `${createHash('sha256').update(readFileSync(full)).digest('hex')}  ${path}`);
}

// Everything the checks found, as data. Without workspaces the fix commits are not checked. Writes nothing, so the console can use it too.
export function verifyEvidence({ root, workspaces }) {
  const logs = readLogs(root);
  const laterGates = new Map(logs.filter((l) => isGateLogId(l.name)).map((l) => [l.name, lastResult(l.events)]));
  const cases = logs.filter((l) => isRunId(l.name)).map((l) => checkCase(root, workspaces, l, laterGates.get(gateLogId(l.name))));
  const shifts = logs.filter((l) => !isRunId(l.name) && !isGateLogId(l.name) && l.events.length > 0).map((l) => checkShift(l, logs));
  const problems = [
    ...logs.filter((l) => !l.chain.ok).map((l) => `${l.file}: line ${l.chain.line}: ${l.chain.error}`),
    ...cases.flatMap((c) => c.problems.map((p) => `${c.runId}: ${p}`)),
  ];
  if (logs.length === 0) problems.push('there are no logs in runs/');
  return { ok: problems.length === 0, logs: logs.map(({ file, chain }) => ({ file, ...chain })), cases, shifts, resumes: logs.flatMap((l) => l.resumes), problems };
}

const resumeText = (r) => {
  const from = r.fromSuperstep === null ? 'from the beginning' : `from step ${r.fromSuperstep}`;
  return `${r.crashed ? 'CRASHED' : 'stopped'} ${r.stoppedAt}, resumed ${r.resumedAt} ${from} (${r.file})`;
};

function caseText(c) {
  const fix = c.fixStatus ? `, fix ${c.fixCommit?.slice(0, 10) ?? 'none'}: ${c.fixStatus}` : '';
  return `${c.runId}  ${c.outcome}, attempts ${c.attempts}, confidence ${c.confidence ?? 'none'}${fix}${c.gate ? `, SonarQube gate ${c.gate.status} ${c.gate.prUrl ?? ''}` : ''}`.trimEnd();
}

function shiftLines(s) {
  return [
    `${s.file}`,
    `  start ${s.startedAt}, end ${s.endedAt} (last event: ${s.lastEvent})`,
    `  at least ${FULL_SHIFT_HOURS} hours: ${s.hours >= FULL_SHIFT_HOURS ? 'yes' : 'NO'}. Working on a case for ${s.workingHours.toFixed(2)} of ${s.hours.toFixed(2)} hours`,
    `  ${s.casesFinished} case run(s) finished, ${s.casesSolved} solved`,
    `  ${s.gaps.length} gap(s) over 10 minutes, ${s.resumes.filter((r) => r.crashed).length} crash(es)`,
    ...s.gaps.map((g) => `  gap ${g.from} to ${g.to} (${Math.round(g.ms / 60_000)} min)`),
  ];
}

// The last line never claims more than was checked.
function verdict(result) {
  if (!result.ok) return 'BROKEN';
  const unchecked = result.cases.filter((c) => c.fixStatus === 'not checked').length;
  return unchecked > 0 ? `VERIFIED, but ${unchecked} fix commit(s) not checked: the workspaces are not on this computer` : 'VERIFIED';
}

export function formatResult(result) {
  const section = (title, lines) => [title, ...(lines.length > 0 ? lines : ['none']).map((l) => `  ${l}`), ''];
  return [
    ...section('Log integrity', result.logs.map((l) => (l.ok ? `OK      ${l.file} (${l.lines} lines)` : `BROKEN  ${l.file} line ${l.line}: ${l.error}`))),
    ...section('Case runs', result.cases.map(caseText)),
    ...section('Shifts', result.shifts.flatMap(shiftLines)),
    ...section('Crashes and resumes', result.resumes.map(resumeText)),
    ...section('Problems', result.problems),
    verdict(result),
  ].join('\n');
}

export function main(argv, env = process.env, print = console.log) {
  const root = resolve(argv.find((a) => a.startsWith('--root='))?.slice('--root='.length) ?? PROJECT_ROOT);
  const result = verifyEvidence({ root, workspaces: workspaceRoot(argv, env) });
  const list = evidenceList(root);
  writeFileAtomic(join(root, LIST_FILE), list.map((l) => `${l}\n`).join(''));
  print(formatResult(result));
  print(`SHA256 of ${list.length} evidence files: ${LIST_FILE}`);
  return result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
