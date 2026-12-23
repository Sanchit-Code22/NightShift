// Read-only access to the crew's files. Only runs/, reports/ and cases/ are ever opened,
// and a link that leads out of its folder is treated as a missing file.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { confidence } from '../crew/confidence.js';
import { DEFAULT_LIMITS } from '../crew/config.js';
import { assertCaseId, assertRunId, insideOrThrow, isCaseId, isInsideDir, isRunId, isShiftId, isSupervisorId } from '../crew/ids.js';
import { verifyLog } from '../crew/log.js';
import { verifyEvidence } from '../../scripts/verify.js';
import { crewStats } from './public/js/team.js';
import { attemptCount, crashesOf, currentStep, openTirionCall, representativeRun, retryCounts, runStatus, stepStrip } from './public/js/model.js';

// The real path of root/folder/...parts, or undefined when it is missing or leaves the folder.
export function safePath(root, folder, ...parts) {
  const base = insideOrThrow(root, folder);
  const target = insideOrThrow(base, join(...parts));
  if (!existsSync(target)) return undefined;
  const real = realpathSync(target);
  return isInsideDir(join(realpathSync(root), folder), real) ? real : undefined;
}

function readText(root, folder, ...parts) {
  const path = safePath(root, folder, ...parts);
  return path ? readFileSync(path, 'utf8') : undefined;
}

// A missing or half-written JSON file gives undefined.
function parseJson(text) {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function parseEvents(text = '') {
  return text
    .split('\n')
    .map((line) => parseJson(line || undefined))
    .filter((e) => typeof e?.event === 'string');
}

function listDir(root, folder) {
  const dir = insideOrThrow(root, folder);
  return existsSync(dir) ? readdirSync(dir) : [];
}

export function runIds(root) {
  const names = listDir(root, 'runs').map((name) => (name.endsWith('.jsonl') ? name.slice(0, -'.jsonl'.length) : name));
  return [...new Set(names.filter(isRunId))].sort((a, b) => b.localeCompare(a));
}

function checkLog(root, runId) {
  const path = safePath(root, 'runs', `${runId}.jsonl`);
  if (!path) return { ok: false, lines: 0, error: 'no event log' };
  try {
    return verifyLog(path);
  } catch {
    return { ok: false, error: 'the log could not be checked' };
  }
}

function loadRun(root, runId) {
  assertRunId(runId);
  const state = parseJson(readText(root, 'runs', runId, 'state.json'));
  const events = parseEvents(readText(root, 'runs', `${runId}.jsonl`));
  return { state, events };
}

function reportText(root, caseId) {
  assertCaseId(caseId);
  return readText(root, 'reports', `${caseId}.md`);
}

// The checkpoints the Coordinator saved in this run.
const checkpointsOf = (root, runId) => parseEvents(readText(root, 'runs', runId, 'checkpoints', 'history.jsonl'));

// What the morning's "grade" wrote, or null before that. It holds only pass or fail, never an answer.
function gradeOf(root, runId) {
  const grade = parseJson(readText(root, 'runs', runId, 'grade.json'));
  if (typeof grade?.hiddenTestsPassed !== 'boolean') return null;
  return { hiddenTestsPassed: grade.hiddenTestsPassed, auditFlags: Number(grade.auditFlags) || 0 };
}

function scoreOf(state, outcome) {
  if (!state || outcome === 'running' || outcome === 'interrupted') return null;
  return confidence(state);
}

function summarizeRun(root, runId, now) {
  const { state, events } = loadRun(root, runId);
  const outcome = runStatus({ state, events, now });
  const ended = outcome !== 'running';
  const score = scoreOf(state, outcome);
  const saved = checkpointsOf(root, runId);
  return {
    runId,
    caseId: runId.slice(0, 'case-000'.length),
    outcome,
    reason: state?.reason ?? state?.error ?? null,
    step: currentStep(events) ?? null,
    steps: stepStrip(events, outcome),
    tirion: openTirionCall(events) ?? null,
    startedAt: events[0]?.ts ?? null,
    finishedAt: ended ? (events.at(-1)?.ts ?? null) : null,
    updatedAt: events.at(-1)?.ts ?? null,
    activeMs: state?.carriedMs ?? 0,
    attempts: attemptCount(state, events),
    round: [2, 'recheck'].includes(state?.round) ? state.round : 1,
    pass: state?.round === 'recheck' && Number.isInteger(state.pass) ? state.pass : null,
    limits: { wallMs: DEFAULT_LIMITS.wallMs, tirionRuns: DEFAULT_LIMITS.tirionRuns },
    tirionRuns: state?.tirionRuns ?? 0,
    retries: retryCounts(events),
    crashes: crashesOf(events),
    brokeOff: events.at(-1)?.event === 'run.failed',
    checkpointAt: saved.at(-1)?.ts ?? null,
    checkpoints: saved.length,
    grade: gradeOf(root, runId),
    confidence: score?.score ?? null,
    log: checkLog(root, runId),
  };
}

export function listRuns(root, now = Date.now()) {
  return runIds(root).map((runId) => summarizeRun(root, runId, now));
}

// The logs in runs/ whose name passes the check, newest first.
function nightLogIds(root, valid) {
  const names = listDir(root, 'runs').filter((name) => name.endsWith('.jsonl')).map((name) => name.slice(0, -'.jsonl'.length));
  return names.filter(valid).sort((a, b) => b.localeCompare(a));
}

// A crash starts a new log, so one night can have several.
const MAX_NIGHT_LOGS = 50;

const nightLog = (root, id) => {
  const events = parseEvents(readText(root, 'runs', `${id}.jsonl`));
  return { startedAt: events[0]?.ts ?? null, endedAt: events.at(-1)?.ts ?? null, events, log: checkLog(root, id) };
};

export const shiftIds = (root) => nightLogIds(root, isShiftId);

// The log of one supervised shift (crash drills), or undefined when there is no such log.
export function drillDetail(root, id) {
  if (!nightLogIds(root, isSupervisorId).includes(id)) return undefined;
  return { drillId: id, ...nightLog(root, id) };
}

const DRILL_EVENTS = new Set(['drill.kill', 'drill.resumed', 'drill.resume-missing']);

// The newest supervised shifts, with only their kills and resumes.
export function listDrills(root) {
  return nightLogIds(root, isSupervisorId)
    .slice(0, MAX_NIGHT_LOGS)
    .map((id) => drillDetail(root, id))
    .filter(Boolean)
    .map((d) => ({ ...d, events: d.events.filter((e) => DRILL_EVENTS.has(e.event)) }));
}

// The log of one shift, or undefined when there is no such shift.
export function shiftDetail(root, shiftId) {
  if (!shiftIds(root).includes(shiftId)) return undefined;
  return { shiftId, ...nightLog(root, shiftId) };
}

// The newest shifts, enough for the activity feed.
export function listShifts(root) {
  return shiftIds(root).slice(0, MAX_NIGHT_LOGS).map((id) => shiftDetail(root, id)).filter(Boolean);
}

// Everything about one run, or undefined when there is no such run.
export function runDetail(root, runId, now = Date.now()) {
  if (!runIds(root).includes(runId)) return undefined;
  const { state, events } = loadRun(root, runId);
  const summary = summarizeRun(root, runId, now);
  return {
    run: summary,
    state: state ?? null,
    events,
    report: reportText(root, summary.caseId) ?? null,
    confidence: scoreOf(state, summary.outcome),
  };
}

// Every member's lifetime figures, over every run.
export function teamStats(root, now = Date.now()) {
  return crewStats(
    runIds(root).map((runId) => {
      const { state, events } = loadRun(root, runId);
      return { run: { caseId: runId.slice(0, 'case-000'.length), outcome: runStatus({ state, events, now }) }, state, events };
    }),
  );
}

const TRANSCRIPT = /^(\d{2,})-(treat|second-opinion)\.json$/;
const REPLY_LIMIT = 20_000;

// Tirion's reply in a saved call: the final text of its result, else the raw output.
function replyOf(stdout) {
  const parsed = parseJson(stdout.trim());
  const text = parsed?.final_text ?? parsed?.result ?? parsed?.message;
  return text === undefined ? stdout.slice(-REPLY_LIMIT) : String(text).slice(0, REPLY_LIMIT);
}

// The replies of a run's Tirion calls, or undefined when there is no such run.
// Only the reply is sent, and only from files that really lie in the run's tirion folder.
export function runTranscripts(root, runId) {
  assertRunId(runId);
  if (!runIds(root).includes(runId)) return undefined;
  const folder = join('runs', runId, 'tirion');
  return listDir(root, folder)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .flatMap((name) => {
      const match = TRANSCRIPT.exec(name);
      const saved = match && parseJson(readText(root, folder, name));
      return typeof saved?.stdout === 'string' ? [{ run: Number(match[1]), role: match[2], reply: replyOf(saved.stdout) }] : [];
    });
}

// Only these three fields of a case are ever sent.
export function listCases(root) {
  return listDir(root, 'cases')
    .filter(isCaseId)
    .sort((a, b) => a.localeCompare(b))
    .map((id) => {
      const spec = parseJson(readText(root, 'cases', id, 'case.json'));
      return spec && { id, summary: spec.summary ?? '', comparison: spec.comparison ?? '' };
    })
    .filter(Boolean);
}

// The checks of "npm run verify", without the fix commits: those are in the workspaces, which are not opened here.
export const checkEvidence = (root) => verifyEvidence({ root });

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

// Outcomes are counted once per case; time, Tirion runs and retries over every run.
export function nightSummary(root, now = Date.now()) {
  const runs = listRuns(root, now);
  const caseIds = new Set([...listCases(root).map((c) => c.id), ...runs.map((r) => r.caseId)]);
  const chosen = [...caseIds].map((id) => representativeRun(runs.filter((r) => r.caseId === id))).filter(Boolean);
  const count = (outcome) => chosen.filter((r) => r.outcome === outcome).length;
  return {
    cases: caseIds.size,
    solved: count('solved'),
    unsolved: count('unsolved'),
    stopped: count('stopped'),
    running: count('running'),
    interrupted: count('interrupted'),
    notRun: caseIds.size - chosen.length,
    runs: runs.length,
    totalMs: sum(runs, (r) => r.activeMs),
    tirionRuns: sum(runs, (r) => r.tirionRuns),
    retries: sum(runs, (r) => r.retries.fix + r.retries.connection),
  };
}
