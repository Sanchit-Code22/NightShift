// Pure functions that turn the crew's events into what the screens show.
// Used by the server and the browser, so it must not touch files or the DOM.
import { memberOfStep } from './crew.js';

export const STEPS = [
  { key: 'intake', label: 'Intake' },
  { key: 'reproduce', label: 'Reproduce' },
  { key: 'bisect', label: 'Time of death' },
  { key: 'treat', label: 'Fix' },
  { key: 'verify', label: 'Verify' },
  { key: 'second-opinion', label: 'Second opinion' },
  { key: 'report', label: 'Report' },
];

// The crew never waits longer than this between two events (a Tirion call or bisect is capped at 10 minutes).
export const STALE_MS = 15 * 60 * 1000;

export const MAX_ATTEMPTS = 3;

const NUMBERED = /^(treat|verify)-(\d+)$/;

export function stepKey(name) {
  const match = NUMBERED.exec(name ?? '');
  return match ? { key: match[1], attempt: Number(match[2]) } : { key: name, attempt: undefined };
}

const WARNING_VERDICTS = new Set(['UNKNOWN', 'COULD_NOT_CHECK', 'BROKEN']);

function finishedStatus(summary) {
  const bad = summary?.verified === false || summary?.reproduced === false || Boolean(summary?.limit);
  if (bad) return 'failed';
  return summary?.inconclusive || WARNING_VERDICTS.has(summary?.verdict) ? 'warning' : 'done';
}

function noteOf(summary) {
  if (summary?.verdict) return summary.verdict;
  if (summary?.inconclusive) return 'inconclusive';
  return summary?.limit;
}

function applyStepEvent(step, entry) {
  const { event, data } = entry;
  if (event === 'step.started') {
    step.status = 'running';
    step.since = entry.ts;
    return;
  }
  step.since = undefined;
  if (event === 'step.failed') {
    step.status = 'failed';
    return;
  }
  step.status = finishedStatus(data.summary);
  step.note = noteOf(data.summary);
  step.ms = (step.ms ?? 0) + (data.ms ?? 0);
}

// status is the run status: solved, unsolved, stopped, running, interrupted or pending.
function settle(step, status) {
  const ended = status === 'solved' || status === 'unsolved' || status === 'stopped';
  if (step.status === 'pending' && ended) step.status = 'skipped';
  if (step.status === 'running' && status !== 'running') {
    step.status = 'failed';
    step.since = undefined;
  }
}

// The 7 steps of one run, each pending, running, done, warning, failed or skipped.
export function stepStrip(events, status) {
  const steps = STEPS.map((s) => ({ ...s, status: 'pending', ms: undefined, attempt: undefined, since: undefined, note: undefined }));
  for (const entry of events) {
    if (entry.event === 'run.resumed') {
      for (const step of steps.filter((s) => s.status === 'running')) step.status = 'pending';
    }
    if (!entry.event.startsWith('step.')) continue;
    const { key, attempt } = stepKey(entry.data?.step);
    const step = steps.find((s) => s.key === key);
    if (!step) continue;
    step.attempt = attempt;
    applyStepEvent(step, entry);
  }
  for (const step of steps) settle(step, status);
  return steps;
}

export function runStatus({ state, events, now }) {
  const last = events.at(-1);
  if (state?.finished || last?.event === 'run.finished') return state?.outcome ?? last?.data?.outcome ?? 'unsolved';
  if (!last || last.event === 'run.failed') return 'interrupted';
  return now - Date.parse(last.ts) > STALE_MS ? 'interrupted' : 'running';
}

// The name of the step that is running, or else of the last one that ran.
export function currentStep(events) {
  return events.findLast((e) => e.event.startsWith('step.'))?.data?.step;
}

// The Tirion call that has started and not finished yet, or undefined.
export function openTirionCall(events) {
  const last = events.findLast((e) => e.event.startsWith('tirion.') || e.event === 'run.resumed');
  if (last?.event !== 'tirion.started' && last?.event !== 'tirion.retry') return undefined;
  return { role: last.data.role, retrying: last.event === 'tirion.retry' };
}

// The fix attempts begun so far, the one that is running included.
export function attemptCount(state, events) {
  const begun = events.filter((e) => e.event === 'step.started').map((e) => stepKey(e.data?.step));
  return Math.max(state?.attempts?.length ?? 0, ...begun.filter((s) => s.key === 'treat').map((s) => s.attempt ?? 1));
}

export function retryCounts(events) {
  const attempts = events.filter((e) => e.event === 'step.started').map((e) => stepKey(e.data?.step));
  const fix = new Set(attempts.filter((a) => a.key === 'treat' && a.attempt > 1).map((a) => a.attempt));
  return { fix: fix.size, connection: events.filter((e) => e.event === 'tirion.retry').length };
}

// A resume of a run that had not finished: the crew was cut off and started again.
export function resumedAfterCrash(events) {
  const resumed = events.findIndex((e) => e.event === 'run.resumed');
  return resumed >= 0 && !events.slice(0, resumed).some((e) => e.event === 'run.finished');
}

// The note on a run.resumed event.
export function resumeNote({ data = {} }) {
  const from = Number.isInteger(data.fromSuperstep) ? `from checkpoint at superstep ${data.fromSuperstep}` : 'from the beginning (no checkpoint yet)';
  return `Restarted ${from}; finished steps were not repeated.`;
}

// The screen an address stands for. #/morning is another name for #/report.
export const RUN_ID = /^case-\d{3}-\d{14}$/;
export const CASE_ID = /^case-\d{3}$/;

export function parseRoute(hash) {
  const text = String(hash);
  const run = /^#\/run\/([^/]*)$/.exec(text);
  if (run) return RUN_ID.test(run[1]) ? { name: 'run', runId: run[1] } : { name: 'notfound' };
  const known = /^#\/case\/([^/]*)$/.exec(text);
  if (known) return CASE_ID.test(known[1]) ? { name: 'case', caseId: known[1] } : { name: 'notfound' };
  if (text.startsWith('#/run/') || text.startsWith('#/case/')) return { name: 'notfound' };
  if (hash === '#/runs') return { name: 'runs' };
  if (hash === '#/crew') return { name: 'crew' };
  return { name: hash === '#/report' || hash === '#/morning' ? 'report' : 'live' };
}

// The run that stands for a case: a running one, else the newest finished one, else the newest.
// A finished re-check only measures consistency, so it does not replace the result.
export function representativeRun(runs) {
  const newest = [...runs].sort((a, b) => b.runId.localeCompare(a.runId));
  const ended = new Set(['solved', 'unsolved', 'stopped']);
  return newest.find((r) => r.outcome === 'running') ?? newest.find((r) => ended.has(r.outcome) && r.round !== 'recheck') ?? newest[0];
}

// One row for each known case, with the run that stands for it (none while queued).
export function caseRows(cases, runs) {
  const ids = [...new Set([...cases.map((c) => c.id), ...runs.map((r) => r.caseId)])].sort((a, b) => a.localeCompare(b));
  return ids.map((id) => ({ id, run: representativeRun(runs.filter((r) => r.caseId === id)) }));
}

export function caseCounts(rows) {
  const count = (test) => rows.filter(test).length;
  return {
    solved: count((r) => r.run?.outcome === 'solved'),
    unsolved: count((r) => r.run?.outcome === 'unsolved' || r.run?.outcome === 'interrupted'),
    stopped: count((r) => r.run?.outcome === 'stopped'),
    running: count((r) => r.run?.outcome === 'running'),
    queued: count((r) => !r.run),
  };
}

export function formatMs(ms) {
  if (ms === undefined || ms === null) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return mins < 60 ? `${mins}m ${secs % 60}s` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

// Whole units where that says it all: "30m", not "30m 0s".
export const shortMs = (ms) => formatMs(ms).replace(/ 0[ms]$/, '');

// The time a running case has worked: what was saved plus the time since the last event.
export function elapsedMs(run, now) {
  const since = run.outcome === 'running' && run.updatedAt ? Math.max(0, now - Date.parse(run.updatedAt)) : 0;
  return run.activeMs + since;
}

const DOING = {
  intake: 'Reading',
  reproduce: 'Reproducing',
  bisect: 'Finding the time of death of',
  treat: 'Fixing',
  verify: 'Verifying',
  'second-opinion': 'Getting a second opinion on',
  report: 'Writing the report on',
};

const doingWords = (run) => (run.tirion?.retrying ? 'Waiting to reach the model for' : (DOING[stepKey(run.step).key] ?? 'Starting'));

export const doingCase = (run) => `${doingWords(run)} ${run.caseId}`;

// What one running run is doing: "Fixing case-007, attempt 2 of 3".
export function doingLine(run) {
  const { attempt } = stepKey(run.step);
  const which = attempt ? `, attempt ${attempt} of ${MAX_ATTEMPTS}` : '';
  return `${doingCase(run)}${which}`;
}

// The status line of the live view, for one running run.
export function statusLine(run, now) {
  return `${doingLine(run)}, ${formatMs(elapsedMs(run, now))}`;
}

// The status line when nothing runs. over: last night's shift has ended and tonight's has not begun.
export function idleLine(queued, over = false) {
  if (over) return 'Shift over at 06:00. See the morning report.';
  return `Off duty. ${queued} ${queued === 1 ? 'case' : 'cases'} waiting for tonight's shift.`;
}

// The morning report's headline.
export function morningLine(stats, over) {
  if (stats.cases === 0) return 'No bugs worked yet.';
  return `${stats.solved} of ${stats.cases} ${stats.cases === 1 ? 'bug' : 'bugs'} closed with passing tests ${over ? 'by 06:00' : 'so far'}.`;
}

export const STATUS_WORDS = {
  solved: 'Solved',
  unsolved: 'Unsolved',
  stopped: 'Stopped',
  running: 'Running',
  interrupted: 'Interrupted',
  queued: 'Queued',
};

export const VERDICT_WORDS = { HOLDS: 'Holds', BROKEN: 'Broken', COULD_NOT_CHECK: 'Could not check', UNKNOWN: 'Could not check' };

// The morning report's filter a run belongs to.
export function filterGroup(outcome) {
  if (outcome === 'solved' || outcome === 'stopped' || outcome === 'running') return outcome;
  return 'unsolved';
}

// The night in numbers, from the run that stands for each case. totalMs covers every run.
export function reportStats(details, totalMs) {
  const runs = details.map((d) => d.run);
  const solved = runs.filter((r) => r.outcome === 'solved');
  const scored = solved.filter((r) => Number.isFinite(r.confidence));
  const count = (group) => runs.filter((r) => filterGroup(r.outcome) === group).length;
  return {
    cases: runs.length,
    solved: solved.length,
    unsolved: count('unsolved'),
    stopped: count('stopped'),
    running: count('running'),
    average: scored.length > 0 ? Math.round(scored.reduce((sum, r) => sum + r.confidence, 0) / scored.length) : null,
    totalMs,
  };
}

export function summarySentence(s) {
  const parts = [`${s.solved} solved with passing tests`, `${s.unsolved} unsolved`, `${s.stopped} stopped`];
  if (s.running) parts.push(`${s.running} still running`);
  const average = s.average === null ? '' : ` Average confidence of solved cases: ${s.average}.`;
  return `The crew worked ${shortMs(s.totalMs) || 'no time'} on ${s.cases} ${s.cases === 1 ? 'case' : 'cases'}: ${parts.join(', ')}.${average}`;
}

export function timeOfDeathLabel(tod) {
  return tod?.commit ? tod.commit.slice(0, 10) : 'Inconclusive';
}

// The plain-text summary that "Copy summary" puts on the clipboard.
export function summaryText(title, stats, details) {
  const lines = details.map(({ run, state }) => {
    const score = Number.isFinite(run.confidence) ? `, confidence ${run.confidence}/100` : '';
    const verdict = VERDICT_WORDS[state?.secondOpinion?.verdict];
    return `- ${run.caseId}: ${STATUS_WORDS[run.outcome] ?? run.outcome}${score}${verdict ? `, second opinion: ${verdict}` : ''}`;
  });
  return [title, summarySentence(stats), '', ...lines].join('\n');
}

// Sort by confidence or duration; runs without a value go last either way.
export function sortDetails(details, { key, direction } = {}) {
  if (!key) return details;
  const value = (d) => (key === 'confidence' ? d.run.confidence : d.run.activeMs);
  const sign = direction === 'ascending' ? 1 : -1;
  return [...details].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return (x === null) - (y === null);
    return (x - y) * sign;
  });
}

// A shift runs from 22:00 to 06:00; work before 06:00 belongs to the evening before.
export function shiftDay(when) {
  return new Date(new Date(when).getTime() - 6 * 60 * 60 * 1000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
}

// The value after "expected:" or "actual:" in the repro output; it is a JSON string, maybe cut off.
function reproValue(output, name) {
  const line = output.split('\n').find((l) => l.startsWith(`${name}:`));
  if (line === undefined) return undefined;
  const raw = line.slice(name.length + 1).trim();
  try {
    return String(JSON.parse(raw));
  } catch {
    return raw.replace(/^"/, '').replace(/"$/, '').replaceAll(String.raw`\n`, '\n').replaceAll(String.raw`\"`, '"');
  }
}

// The first line where the expected and the actual output differ, or undefined.
// Blank lines only count when nothing else differs (most cases ignore whitespace between tags).
export function firstDifference(output = '') {
  const expected = reproValue(output, 'expected');
  const actual = reproValue(output, 'actual');
  if (expected === undefined || actual === undefined) return undefined;
  for (const keep of [(l) => l.trim() !== '', () => true]) {
    const a = expected.split('\n').filter(keep);
    const b = actual.split('\n').filter(keep);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] !== b[i]) return { line: i + 1, expected: a[i] ?? '(no line)', actual: b[i] ?? '(no line)' };
    }
  }
  return undefined;
}

// Tirion's own words about the cause, from the last attempt of this run.
export function causeText(state) {
  const summary = state?.fix ? state.attempts?.at(-1)?.summary : undefined;
  if (!summary) return undefined;
  const start = summary.indexOf('**Cause:**');
  if (start < 0) return summary;
  const rest = summary.slice(start + '**Cause:**'.length);
  const end = rest.indexOf('**Fix:**');
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

const labelOf = (name) => {
  const { key, attempt } = stepKey(name);
  const label = STEPS.find((s) => s.key === key)?.label.toLowerCase() ?? 'a step';
  return attempt > 1 ? `${label} (attempt ${attempt})` : label;
};

const short = (text) => {
  const line = String(text ?? '').replaceAll('\n', ' ');
  return line.length > 180 ? `${line.slice(0, 180)}…` : line;
};

const because = (text) => (text ? `: ${short(text)}` : '');

function finishedLine({ step, ms, summary }) {
  const took = ms === undefined ? '' : ` in ${formatMs(ms)}`;
  if (finishedStatus(summary) === 'failed') return `Did not pass ${labelOf(step)}${because(summary?.limit)}`;
  if (summary?.verdict) return `Second opinion: ${VERDICT_WORDS[summary.verdict] ?? summary.verdict}${took}`;
  if (summary?.inconclusive) return `Finished ${labelOf(step)}${took}, inconclusive`;
  return `Finished ${labelOf(step)}${took}`;
}

const LINES = {
  'run.started': () => 'Opened the case',
  'run.resumed': () => 'Resumed from checkpoint',
  'run.finished': (d) => `Run finished: ${STATUS_WORDS[d.outcome]?.toLowerCase() ?? 'ended'}`,
  'run.failed': (d) => `The run broke off${because(d.error)}`,
  'case.ended': (d) => `Case ${STATUS_WORDS[d.outcome]?.toLowerCase() ?? 'ended'}${because(d.reason)}`,
  'step.started': (d) => `Started ${labelOf(d.step)}`,
  'step.finished': finishedLine,
  'step.failed': (d) => `${labelOf(d.step)} failed${because(d.error)}`,
  'tirion.started': (d) => (d.role === 'second-opinion' ? 'Tirion started a second opinion' : 'Tirion started a fix'),
  'tirion.finished': (d) => (d.timedOut ? 'Tirion ran out of time' : `Tirion returned ${d.role === 'second-opinion' ? 'its second opinion' : 'its fix'}`),
  'tirion.retry': (d) => `Could not reach the model, trying again${because(d.error)}`,
  'tirion.permissions': (d) => `Tirion asked for permission: ${d.auto_approved ?? 0} approved, ${d.denied ?? 0} denied`,
  'bisect.result': (d) => {
    if (d.commit) return `Time of death: commit ${d.commit.slice(0, 10)}`;
    return d.olderThanHistory ? 'The bug is older than the history' : `Time of death inconclusive${because(d.inconclusive)}`;
  },
  'verify.failed': (d) => `The fix failed its tests${because(d.failure)}`,
  'report.written': () => 'Report written',
};

// One plain-English line for an event.
export function eventLine({ event, data = {} }) {
  const line = Object.hasOwn(LINES, event) ? LINES[event](data) : 'Noted in the log';
  return line.charAt(0).toUpperCase() + line.slice(1);
}

const ENDING_ICONS = { solved: ['check-circle', 'success'], unsolved: ['x-circle', 'danger'], stopped: ['minus-circle', 'neutral'] };
const STATUS_ICONS = { done: ['check-circle', 'success'], failed: ['x-circle', 'danger'], warning: ['alert-triangle', 'warning'] };
const EVENT_ICONS = {
  'run.started': ['play', 'neutral'],
  'run.resumed': ['alert-triangle', 'warning'],
  'run.failed': ['x-circle', 'danger'],
  'step.started': ['play', 'neutral'],
  'step.failed': ['x-circle', 'danger'],
  'tirion.started': ['clock', 'neutral'],
  'tirion.finished': ['clock', 'neutral'],
  'tirion.retry': ['alert-triangle', 'warning'],
  'tirion.permissions': ['shield-check', 'neutral'],
  'bisect.result': ['git-commit', 'neutral'],
  'verify.failed': ['x-circle', 'danger'],
  'report.written': ['file-text', 'neutral'],
  'shift.case_failed': ['x-circle', 'danger'],
  'shift.stopped': ['x-circle', 'danger'],
};

// [icon name, colour token] of an event.
export function eventIcon({ event, data = {} }) {
  if (event === 'run.finished' || event === 'case.ended') return ENDING_ICONS[data.outcome] ?? ['circle', 'neutral'];
  if (event === 'step.finished') return STATUS_ICONS[finishedStatus(data.summary)];
  return EVENT_ICONS[event] ?? ['circle', 'neutral'];
}

// The bars of one run in the waterfall, in wall-clock milliseconds, and the times
// at which the crew restarted after a crash. An open segment ends at now.
export function laneTrace(events, status, now) {
  const segments = [];
  const resumes = [];
  let open;
  let last;
  const close = (end, result) => {
    if (!open) return;
    Object.assign(open, { end, status: result, running: false });
    open = undefined;
  };
  for (const entry of events) {
    const at = Date.parse(entry.ts);
    if (entry.event === 'run.resumed') {
      if (!events.slice(0, events.indexOf(entry)).some((e) => e.event === 'run.finished')) resumes.push({ at, note: resumeNote(entry) });
      close(last ?? at, 'done');
    } else if (entry.event === 'step.started') {
      close(at, 'done');
      const { key, attempt } = stepKey(entry.data?.step);
      const label = STEPS.find((s) => s.key === key)?.label ?? 'Step';
      open = { label: attempt > 1 ? `${label} ${attempt}` : label, member: memberOfStep(entry.data?.step).id, start: at, end: now, status: 'running', running: true };
      segments.push(open);
    } else if (entry.event === 'step.finished') {
      close(at, finishedStatus(entry.data?.summary));
    } else if (entry.event === 'step.failed') {
      close(at, 'failed');
    }
    last = at;
  }
  if (status !== 'running') close(last, 'failed');
  return { segments, resumes };
}

const HOUR = 60 * 60 * 1000;

// The night's time axis: whole hours around every event and now.
export function timeAxis(events, now) {
  const times = events.map((e) => Date.parse(e.ts)).filter(Number.isFinite);
  const start = new Date(times.reduce((a, b) => Math.min(a, b), now));
  start.setMinutes(0, 0, 0);
  const finish = new Date(times.reduce((a, b) => Math.max(a, b), now));
  finish.setMinutes(0, 0, 0);
  const from = start.getTime();
  const to = finish.getTime() + HOUR;
  const every = Math.ceil((to - from) / HOUR / 10) * HOUR;
  const ticks = [];
  for (let t = from; t < to; t += every) ticks.push(t);
  return { from, to, ticks, every };
}

const MINUTE = 60 * 1000;

// The live timeline: fitted to the activity, with minute ticks, when it all happened within
// two hours; whole hours otherwise. The shift sky always shows the whole night.
export function liveAxis(events, now) {
  const times = events.map((e) => Date.parse(e.ts)).filter(Number.isFinite);
  const start = times.reduce((a, b) => Math.min(a, b), now);
  return now - start <= 2 * HOUR ? fitAxis(start, now, MINUTE) : timeAxis(events, now);
}

const NICE_SECONDS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14_400, 43_200, 86_400];

// The time axis of one run, fitted to it so that short steps stay readable.
// minEvery: the smallest step between ticks.
export function fitAxis(start, end, minEvery = 0) {
  const span = Math.max(end - start, 1000);
  const every = (NICE_SECONDS.find((s) => span / (s * 1000) <= 6) ?? Math.ceil(span / 6 / 86_400_000) * 86_400) * 1000;
  return axisOf(start, span, Math.max(every, minEvery));
}

function axisOf(start, span, every) {
  const from = Math.floor(start / every) * every;
  const to = Math.ceil((start + span) / every) * every;
  const ticks = [];
  for (let t = from; t < to; t += every) ticks.push(t);
  return { from, to, ticks, every };
}
