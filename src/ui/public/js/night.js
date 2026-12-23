// Pure functions for the night as a whole: when the shift ran, how long the crew worked, its crashes,
// its grades and what went wrong. Every number comes from the logs. Must not touch files or the DOM.
import { formatMs, representativeRun, shortMs } from './model.js';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The latest shift: { startedAt, until, endedAt } in milliseconds, or undefined when no shift was logged.
// A crash starts a new shift log with the same "until", so those logs are one shift.
export function latestShift(shifts = []) {
  const all = shifts.flatMap(({ events, startedAt, endedAt }) => {
    const until = Date.parse(events.find((e) => e.event === 'shift.started')?.data?.until);
    return Number.isFinite(until) ? [{ until, start: Date.parse(startedAt), end: Date.parse(endedAt) }] : [];
  });
  if (all.length === 0) return undefined;
  const { until } = all.reduce((a, b) => (b.start > a.start ? b : a), all[0]);
  const same = all.filter((s) => s.until === until);
  return { startedAt: Math.min(...same.map((s) => s.start)), until, endedAt: Math.max(...same.map((s) => s.end)) };
}

// Only tonight's runs, from the night's start. The latest drill (by startedAt) starts the night, unless the shift
// started after that drill ended (a new night without a supervisor): then the shift's start does. A shift inside
// the drill, or a drill still running, leaves the drill's start (a supervisor restarts the shift after every kill).
// With no drill the shift's start counts; with neither, every run counts.
export function tonightRuns(runs, drills = [], shift) {
  const latest = drills
    .map((d) => ({ start: Date.parse(d?.startedAt), end: Date.parse(d?.endedAt) }))
    .filter((d) => Number.isFinite(d.start))
    .reduce((a, b) => (a && a.start >= b.start ? a : b), undefined);
  const shiftStart = Number.isFinite(shift?.startedAt) ? shift.startedAt : undefined;
  let from;
  if (!latest) from = shiftStart;
  else if (shiftStart !== undefined && Number.isFinite(latest.end) && shiftStart > latest.end) from = shiftStart;
  else from = latest.start;
  if (from === undefined) return runs;
  return runs.filter((r) => Date.parse(r.startedAt) >= from);
}

// The time covered by at least one [from, to] pair.
export function coveredMs(spans) {
  let total = 0;
  let reached = -Infinity;
  for (const [from, to] of spans.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, to - Math.max(from, reached));
    reached = Math.max(reached, to);
  }
  return total;
}

// The times a run was worked on. The time between a crash and its resume does not count.
function runSpans(run) {
  if (!run.startedAt) return [];
  const stops = run.crashes.map((c) => [Date.parse(c.stoppedAt), Date.parse(c.resumedAt)]);
  const from = [Date.parse(run.startedAt), ...stops.map(([, resumed]) => resumed)];
  const to = [...stops.map(([stopped]) => stopped), Date.parse(run.updatedAt)];
  return from.map((start, i) => [start, to[i]]);
}

// The night in numbers. nights: the logs of shifts and of supervised shifts.
export function nightFacts(runs, nights = []) {
  const shiftSpans = nights.map((n) => [Date.parse(n.startedAt), Date.parse(n.endedAt)]);
  const resumed = runs.reduce((n, r) => n + r.crashes.length, 0);
  const lost = runs.filter((r) => r.outcome === 'interrupted' && !r.brokeOff).length;
  return { workedMs: coveredMs([...shiftSpans, ...runs.flatMap(runSpans)]), crashes: resumed + lost, resumed };
}

export function crashWords({ crashes, resumed }) {
  if (crashes === 0) return 'No crashes.';
  if (resumed < crashes) return `${count(crashes, 'crash', 'crashes')}, ${resumed} resumed.`;
  const all = { 1: 'resumed', 2: 'both resumed' }[crashes] ?? 'all resumed';
  return `${count(crashes, 'crash', 'crashes')}, ${all}.`;
}

// The first sentence of the report. stats: reportStats.
export function nightSentence(stats, facts) {
  if (stats.cases === 0) return 'No case has run yet.';
  const results = [[stats.solved, 'solved', true], [stats.unsolved, 'unsolved', true], [stats.stopped, 'stopped'], [stats.running, 'still running']];
  const parts = results.filter(([n, , always]) => always || n > 0).map(([n, word]) => `${n} ${word}`);
  return `The crew worked ${count(stats.cases, 'case')} for ${shortMs(facts.workedMs)}: ${parts.join(', ')}. ${crashWords(facts)}`;
}

// How many graded fixes pass the real developers' hidden tests.
export function gradeSummary(runs) {
  const graded = runs.filter((r) => r.grade);
  return { graded: graded.length, passed: graded.filter((r) => r.grade.hiddenTestsPassed).length, waiting: runs.length - graded.length };
}

export function gradeWords({ graded, passed, waiting }) {
  if (graded === 0) return 'Not graded yet';
  return `${passed} of ${graded}${waiting > 0 ? ` (${waiting} not graded yet)` : ''}`;
}

function reasonOf(run) {
  if (run.outcome === 'interrupted' && !run.brokeOff) return 'cut off and not resumed';
  return String(run.reason ?? 'no reason in the log').split('\n')[0].slice(0, 200);
}

// Runs with the same words become one item: { text, runs }.
function grouped(runs, words) {
  const groups = new Map();
  for (const run of runs) {
    const text = words(run);
    groups.set(text, [...(groups.get(text) ?? []), run]);
  }
  return [...groups].map(([text, list]) => ({ text, runs: list })).sort((a, b) => b.runs.length - a.runs.length);
}

const UNCHECKED = new Set(['COULD_NOT_CHECK', 'UNKNOWN']);

// What did not go well, as [{ title, items: [{ text, runs }] }]. Parts with nothing in them are left out.
export function wentWrong(details, runs) {
  const pick = (test) => details.filter(({ run, state }) => test(state ?? {}, run)).map((d) => d.run);
  const failedBefore = runs.filter((r) => {
    const chosen = representativeRun(runs.filter((other) => other.caseId === r.caseId));
    return chosen !== r && !['solved', 'running'].includes(r.outcome);
  });
  const sections = [
    ['Unsolved cases, by reason', grouped(pick((_, run) => !['solved', 'running'].includes(run.outcome)), reasonOf)],
    ['Time of death not found', [
      ...grouped(pick(({ timeOfDeath: t }) => t?.inconclusive && !t.commit && !t.olderThanHistory), () => 'git bisect was inconclusive'),
      ...grouped(pick(({ timeOfDeath: t }) => t?.olderThanHistory), () => 'the bug is older than the history in the workspace'),
    ]],
    ['Second opinion', [
      ...grouped(pick(({ secondOpinion: s }) => s?.verdict === 'BROKEN'), () => 'broke a fix that had passed the tests'),
      ...grouped(pick(({ secondOpinion: s }) => UNCHECKED.has(s?.verdict)), () => 'could not check the fix'),
    ]],
    ['Earlier runs that failed', grouped(failedBefore, reasonOf)],
    ['Crashes', runs.flatMap((r) => r.crashes.map((c) => ({ text: crashText(c), runs: [r] })))],
  ];
  return sections.filter(([, items]) => items.length > 0).map(([title, items]) => ({ title, items }));
}

const oneLine = (text, max) => {
  const line = String(text ?? '')
    .replace(/^[ \t]*(?:[#>][ \t]*)+/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(^|[^\w])__([^_\n]+)__(?![\w])/g, '$1$2')
    .replace(/(^|[^\w])_([^_\n]+)_(?![\w])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

const LOW_CONFIDENCE = 70;
const FINISHED = new Set(['solved', 'unsolved', 'stopped']);

// What a person should do first, as [{ caseId, runId, action, reason, confidence }]: broken fixes, then unsolved
// cases, then solved cases with low confidence. A case appears once, under its most urgent action.
export function needsYou(details) {
  const lines = { broken: [], unsolved: [], check: [] };
  for (const { run, state } of details) {
    const base = { caseId: run.caseId, runId: run.runId, confidence: Number.isFinite(run.confidence) ? run.confidence : undefined };
    if (state?.secondOpinion?.verdict === 'BROKEN') {
      lines.broken.push({ ...base, action: 'review before merging', reason: oneLine(state.secondOpinion.summary, 140) || 'the second opinion broke this fix' });
    } else if (!['solved', 'stopped', 'running'].includes(run.outcome)) {
      lines.unsolved.push({ ...base, action: 'look at the reason', reason: oneLine(reasonOf(run), 140) });
    } else if (run.outcome === 'solved' && base.confidence !== undefined && base.confidence < LOW_CONFIDENCE) {
      lines.check.push({ ...base, action: 'check the fix', reason: oneLine(state?.secondOpinion?.summary || `confidence is below ${LOW_CONFIDENCE}`, 140) });
    }
  }
  return [...lines.broken, ...lines.unsolved, ...lines.check];
}

// Every crash of the night, oldest first, and the total line. kills: [{ caseId, runId, stoppedAt, resumedAt, fromSuperstep, downMs }].
export function killLog(runs) {
  const kills = runs
    .flatMap((r) => r.crashes.map((c) => ({ caseId: r.caseId, runId: r.runId, ...c, downMs: Date.parse(c.resumedAt) - Date.parse(c.stoppedAt) })))
    .sort((a, b) => Date.parse(a.stoppedAt) - Date.parse(b.stoppedAt));
  const lost = runs.filter((r) => r.outcome === 'interrupted' && !r.brokeOff).length;
  const total = kills.length + lost;
  if (total === 0) return { kills, total: 'No kills tonight.' };
  const again = kills.filter((k) => !Number.isInteger(k.fromSuperstep)).length;
  const parts = [count(total, 'kill'), `${kills.length} resumed`];
  if (kills.length < total) parts.push(`${total - kills.length} not resumed`);
  parts.push(again > 0 ? `${count(again, 'case')} started again from the beginning` : 'no finished work repeated');
  return { kills, total: `${parts.join(', ')}.` };
}

// For each case: how many of its finished runs this night solved it. Cases not solved every time come first.
export function holdUp(runs) {
  const cases = new Map();
  for (const run of runs.filter((r) => FINISHED.has(r.outcome))) {
    const entry = cases.get(run.caseId) ?? { caseId: run.caseId, solved: 0, finished: 0 };
    entry.finished += 1;
    if (run.outcome === 'solved') entry.solved += 1;
    cases.set(run.caseId, entry);
  }
  const rows = [...cases.values()].sort((a, b) => Number(a.solved === a.finished) - Number(b.solved === b.finished) || a.caseId.localeCompare(b.caseId));
  const solved = rows.reduce((n, r) => n + r.solved, 0);
  const finished = rows.reduce((n, r) => n + r.finished, 0);
  const every = rows.filter((r) => r.solved === r.finished).length;
  const total = finished === 0 ? 'No run has finished yet.' : `${solved} of ${count(finished, 'finished run')} solved; ${every} of ${count(rows.length, 'case')} solved every time.`;
  return { rows, total };
}

export const resumedFrom = (step) => (Number.isInteger(step) ? `Resumed from step ${step}, finished work not repeated` : 'Started again from the beginning, no step was saved yet');

function crashText({ stoppedAt, resumedAt, fromSuperstep }) {
  return `Cut off, then taken up again ${formatMs(Date.parse(resumedAt) - Date.parse(stoppedAt))} later. ${resumedFrom(fromSuperstep)}`;
}
