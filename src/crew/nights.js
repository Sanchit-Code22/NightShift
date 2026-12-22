// docs/data/nights/<date>.json: one file for each night the crew worked, and docs/data/nights.json,
// the list of nights. Everything comes from the event logs and states in runs/, so the files can be
// rebuilt at any time (also after a crash). A night runs from noon to noon and has the date of its evening.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { confidence } from './confidence.js';
import { readJson, writeJsonAtomic } from './files.js';
import { findingLines, gateNeedsYou, gateOf } from './gate-result.js';
import { isRunId } from './ids.js';
import { verifyLog } from './log.js';
import { dedupeBlocks } from './report.js';
import { MODEL_UNAVAILABLE } from './steps.js';

const VERSION = 1;
const HALF_DAY_MS = 12 * 60 * 60 * 1000;
const NIGHT_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;
const ENDED = new Set(['run.finished', 'run.failed']);

const nightsDir = (root) => join(root, 'docs', 'data', 'nights');
const indexFile = (root) => join(root, 'docs', 'data', 'nights.json');

export function nightOf(ts, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.parse(ts) - HALF_DAY_MS));
  const part = (type) => parts.find((p) => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// These files are published: folders of this computer and user names are taken out.
export function withoutLocalPaths(text, cfg) {
  let out = String(text ?? '');
  for (const [dir, label] of [[cfg.root, '<project>'], [cfg.workspaceRoot, '<workspaces>'], [homedir(), '~']]) {
    if (!dir) continue;
    for (const form of new Set([dir, dir.replaceAll('\\', '/'), dir.replaceAll('\\', '\\\\')])) out = out.replaceAll(form, label);
  }
  return out.replace(/(?:[A-Za-z]:)?[\\/]{1,4}(?:Users|home)[\\/]{1,4}[^\\/\s"'`]+/g, '~');
}

// The lines of a log. A line cut off by a crash is left out here; verifyLog reports it.
function readEvents(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

// A resumed run whose last line was not an end was cut off (crash, kill or power cut).
const wasCutOff = (events, i) => events[i].event === 'run.resumed' && i > 0 && !ENDED.has(events[i - 1].event);

const DESCRIBE = {
  'run.started': () => ['Run started'],
  'run.resumed': (d) => [d.fromSuperstep === null ? 'Run started again' : 'Run picked up from its last checkpoint'],
  'tirion.retry': (d) => [`Lost the connection to the model, retry ${d.retry}`, true],
  'tirion.finished': (d) => {
    const who = { treat: 'Tirion fix attempt', 'gate-fix': 'Tirion fix for SonarQube' }[d.role] ?? 'Tirion second opinion';
    return d.status === 'succeeded' ? [`${who} finished`] : [`${who} failed (exit ${d.exitCode})`, true];
  },
  'verify.failed': (d) => [`Fix attempt ${d.attempt} did not pass the tests`, true],
  'case.ended': (d) => (d.outcome === 'solved' ? [`Fix passed the tests (${d.reason})`] : [`Case ${d.outcome}: ${d.reason}`, true]),
  'step.finished': (d) => (d.step === 'second-opinion' && d.summary?.verdict ? [`Second opinion: ${d.summary.verdict}`, d.summary.verdict !== 'HOLDS'] : undefined),
  'gate.published': (d) => [`Fix published as a pull request: ${d.prUrl}`],
  'gate.result': (d) => [`SonarQube gate: ${d.status}${d.reason ? ` (${d.reason})` : ''}`, d.status !== 'PASSED'],
  'gate.fix_requested': (d) => [`SonarQube's findings (${d.findings}) went back to Tirion`],
  'report.written': () => ['Report written'],
  'run.failed': (d) => [`Run failed: ${d.error}`, true],
};

function timelineOf(events, clean) {
  const lines = [];
  for (const [i, e] of events.entries()) {
    if (wasCutOff(events, i)) lines.push({ at: events[i - 1].ts, text: 'Run was cut off', bad: true });
    const [text, bad] = DESCRIBE[e.event]?.(e.data) ?? [];
    if (text) lines.push({ at: e.ts, text: clean(text), bad: Boolean(bad) });
  }
  return lines;
}

// Time between the first and last line of each session, so the time while the crew was down is not counted.
function activeMsOf(events) {
  let total = 0;
  for (let i = 1; i < events.length; i++) {
    if (events[i].event !== 'run.resumed') total += Date.parse(events[i].ts) - Date.parse(events[i - 1].ts);
  }
  return total;
}

// Runs from before the diff was saved in the state: take it from the report, if that is still about this run.
function diffFromReport(root, state) {
  const path = join(root, 'reports', `${state.caseId}.md`);
  if (!existsSync(path)) return undefined;
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (!text.includes(`\nRun: ${state.runId}\n`)) return undefined;
  return /\n```diff\n([\s\S]*?)\n```/.exec(text)?.[1].trimEnd();
}

function gateEvidence(cfg, state, clean) {
  const gate = gateOf(cfg.root, state);
  return gate && {
    status: gate.status,
    prUrl: gate.prUrl,
    sha: gate.sha,
    checkedAt: gate.checkedAt,
    reason: gate.reason && clean(gate.reason),
    findings: findingLines(gate).map((line) => clean(line)),
    firstStatus: state.gateChecks?.[0]?.status,
    tirionFix: state.gateFix?.result,
  };
}

function evidenceOf(cfg, state, clean) {
  const { score, parts } = confidence(state);
  const tod = state.timeOfDeath;
  return {
    score,
    parts,
    input: state.case?.input,
    reproOutput: clean(state.reproOutput),
    timeOfDeath: tod && { commit: tod.commit, subject: tod.subject, verified: Boolean(tod.verified), olderThanHistory: Boolean(tod.olderThanHistory), inconclusive: tod.inconclusive && clean(tod.inconclusive) },
    fix: state.fix && {
      branch: state.fix.branch,
      commit: state.fix.commit,
      changedFiles: state.fix.changedFiles,
      cause: clean(dedupeBlocks(state.attempts?.at(-1)?.summary ?? '')),
      diff: state.fix.diff ?? diffFromReport(cfg.root, state),
    },
    gate: gateEvidence(cfg, state, clean),
    secondOpinion: state.secondOpinion && { verdict: state.secondOpinion.verdict, modified: Boolean(state.secondOpinion.modified), summary: clean(state.secondOpinion.summary) },
  };
}

// What one run did during one night (events holds only the lines of that night).
function runEntry(cfg, runId, events, cutOffLater) {
  const clean = (text) => withoutLocalPaths(text, cfg);
  const dir = join(cfg.root, 'runs', runId);
  const last = events.findLast((e) => ENDED.has(e.event));
  const end = events.at(-1) === last ? last : undefined;
  const count = (event) => events.filter((e) => e.event === event).length;
  const state = readJson(join(dir, 'state.json'), undefined);
  const outcome = end ? (end.data.outcome ?? 'error') : 'unfinished';
  const timeline = timelineOf(events, clean);
  if (cutOffLater) timeline.push({ at: events.at(-1).ts, text: 'Run was cut off', bad: true });
  const grade = readJson(join(dir, 'grade.json'), undefined);
  return {
    runId,
    caseId: runId.slice(0, 'case-000'.length),
    outcome,
    reason: clean(end?.data.error ?? events.findLast((e) => e.event === 'case.ended')?.data.reason),
    startedAt: events[0].ts,
    endedAt: events.at(-1).ts,
    activeMs: activeMsOf(events),
    tirionRuns: count('tirion.started'),
    failedTirionRuns: events.filter((e) => e.event === 'tirion.finished' && e.data.status !== 'succeeded').length,
    connectionRetries: count('tirion.retry'),
    cutOffs: events.filter((_, i) => wasCutOff(events, i)).length + (cutOffLater ? 1 : 0),
    steps: events.filter((e) => e.event === 'step.finished').map((e) => ({ name: e.data.step, ms: e.data.ms })),
    log: verifyLog(join(cfg.root, 'runs', `${runId}.jsonl`)),
    grade: grade && { hiddenTestsPassed: grade.hiddenTestsPassed, auditFlags: grade.auditFlags },
    evidence: outcome !== 'unfinished' && state ? evidenceOf(cfg, state, clean) : undefined,
    timeline,
  };
}

// { date: [run entries] } for every run in runs/.
function runsByNight(cfg) {
  const dir = join(cfg.root, 'runs');
  const nights = {};
  if (!existsSync(dir)) return nights;
  const ids = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -'.jsonl'.length)).filter(isRunId);
  for (const runId of ids) {
    const all = readEvents(join(dir, `${runId}.jsonl`));
    const byDate = Map.groupBy(all, (e) => nightOf(e.ts, cfg.timeZone));
    for (const [date, events] of byDate) {
      const next = all.indexOf(events.at(-1)) + 1;
      (nights[date] ??= []).push(runEntry(cfg, runId, events, next < all.length && wasCutOff(all, next)));
    }
  }
  return nights;
}

// Runs saved earlier but not in runs/ on this computer stay in the file, and so does an old diff.
function mergeRuns(fresh, saved = []) {
  const known = new Map(saved.map((r) => [r.runId, r]));
  for (const run of fresh) {
    const oldDiff = known.get(run.runId)?.evidence?.fix?.diff;
    if (run.evidence?.fix && oldDiff) run.evidence.fix.diff ??= oldDiff;
    known.set(run.runId, run);
  }
  return [...known.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.runId.localeCompare(b.runId));
}

// One result for each bug: solved if any run of the night solved it, else its last finished run.
function bugResults(runs) {
  const bugs = new Map();
  for (const run of runs) {
    const old = bugs.get(run.caseId);
    const keepOld = old && (old.outcome === 'solved' || (run.outcome === 'unfinished' && old.outcome !== 'unfinished'));
    if (!keepOld || run.outcome === 'solved') bugs.set(run.caseId, run);
  }
  return [...bugs.values()];
}

const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);

function summaryOf(runs, bugs) {
  const solved = bugs.filter((b) => b.outcome === 'solved').length;
  const unfinished = bugs.filter((b) => b.outcome === 'unfinished').length;
  return {
    solved,
    unsolved: bugs.length - solved - unfinished,
    unfinished,
    failedRuns: runs.filter((r) => r.outcome !== 'solved' && r.outcome !== 'unfinished').length,
    tirionRuns: sum(runs, 'tirionRuns'),
    cutOffs: sum(runs, 'cutOffs'),
    activeMs: sum(runs, 'activeMs'),
  };
}

function wentWrong(run) {
  const { caseId: id } = run;
  const lines = [];
  if (run.cutOffs > 0) lines.push(`${id}: the run was cut off ${run.cutOffs === 1 ? 'once' : `${run.cutOffs} times`}.`);
  if (run.connectionRetries > 0) lines.push(`${id}: lost the connection to the model, ${run.connectionRetries} ${run.connectionRetries === 1 ? 'retry' : 'retries'}.`);
  if (run.failedTirionRuns > 0) lines.push(`${id}: ${run.failedTirionRuns} of ${run.tirionRuns} Tirion runs failed.`);
  if (run.outcome !== 'solved' && run.outcome !== 'unfinished') lines.push(`${id}: ${run.outcome}. ${run.reason}`);
  if (run.evidence?.secondOpinion?.verdict === 'BROKEN') lines.push(`${id}: the second opinion broke the fix.`);
  const gate = run.evidence?.gate;
  if (gate?.status === 'FAILED') lines.push(`${id}: SonarQube did not accept the fix.`);
  if (gate?.status === 'NOT_CHECKED') lines.push(`${id}: SonarQube did not check the fix (${gate.reason || 'no reason given'}).`);
  if (!run.log.ok) lines.push(`${id}: the log of ${run.runId} is damaged at line ${run.log.line}.`);
  return lines;
}

function needsYou(bug) {
  const { caseId: id, evidence } = bug;
  if (bug.outcome === 'unfinished') return `${id}: not finished. The next nightly run continues it.`;
  if (bug.reason === MODEL_UNAVAILABLE) return `${id}: the model was down. Check Tirion's sign-in; the next nightly run tries this bug again.`;
  if (bug.outcome !== 'solved') return `${id}: still broken. Decide if it is worth another night.`;
  const files = evidence?.fix?.changedFiles.length ?? 0;
  const doubt = evidence?.secondOpinion?.verdict === 'HOLDS' ? '' : ' The second opinion did not confirm it, so check it first.';
  return `${id}: review the fix (${files} ${files === 1 ? 'file' : 'files'}, confidence ${evidence?.score ?? 0}).${doubt}${gateNeedsYou(evidence?.gate)}`;
}

export function buildNight(date, timeZone, runs) {
  const bugs = bugResults(runs);
  return {
    version: VERSION,
    date,
    timeZone,
    startedAt: runs[0].startedAt,
    endedAt: runs.map((r) => r.endedAt).sort((a, b) => a.localeCompare(b)).at(-1),
    summary: summaryOf(runs, bugs),
    wentWrong: runs.flatMap(wentWrong),
    needsYou: bugs.map(needsYou),
    bugs: bugs.map((b) => ({ caseId: b.caseId, runId: b.runId, outcome: b.outcome, score: b.evidence?.score ?? 0 })),
    runs,
  };
}

// Rebuild the files of every night found in runs/, then the list of all saved nights (oldest first).
export function saveNights(cfg) {
  const dir = nightsDir(cfg.root);
  for (const [date, fresh] of Object.entries(runsByNight(cfg))) {
    const path = join(dir, `${date}.json`);
    writeJsonAtomic(path, buildNight(date, cfg.timeZone, mergeRuns(fresh, readJson(path, undefined)?.runs)));
  }
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => NIGHT_FILE.test(f)).sort((a, b) => a.localeCompare(b)) : [];
  const nights = files.map((file) => {
    const { date, startedAt, endedAt, summary } = readJson(join(dir, file));
    return { date, file: `nights/${file}`, startedAt, endedAt, ...summary };
  });
  writeJsonAtomic(indexFile(cfg.root), { version: VERSION, nights });
  return nights;
}

// During a run: a problem with these files must never stop the crew.
export function trySaveNights(cfg, warn = console.error) {
  try {
    saveNights(cfg);
    return true;
  } catch (error) {
    warn(`warning: the night report was not saved (${error.message}); run "nights" to build it again`);
    return false;
  }
}
