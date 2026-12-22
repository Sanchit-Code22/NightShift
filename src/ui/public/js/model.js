// Pure functions that turn the crew's events into what the screens show.
// Used by the server and the browser, so it must not touch files or the DOM.

export const STEPS = [
  { key: 'intake', label: 'intake' },
  { key: 'reproduce', label: 'reproduce' },
  { key: 'bisect', label: 'time of death' },
  { key: 'treat', label: 'treat' },
  { key: 'verify', label: 'verify' },
  { key: 'second-opinion', label: 'second opinion' },
  { key: 'report', label: 'report' },
];

// The crew never waits longer than this between two events (a Tirion call or bisect is capped at 10 minutes).
export const STALE_MS = 15 * 60 * 1000;

const NUMBERED = /^(treat|verify)-(\d+)$/;

export function stepKey(name) {
  const match = NUMBERED.exec(name ?? '');
  return match ? { key: match[1], attempt: Number(match[2]) } : { key: name, attempt: undefined };
}

function finishedStatus(summary) {
  const bad = summary?.verified === false || summary?.reproduced === false || Boolean(summary?.limit);
  return bad ? 'failed' : 'done';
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

// The 7 steps of one run, each pending, running, done, failed or skipped.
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

export function retryCounts(events) {
  const attempts = events.filter((e) => e.event === 'step.started').map((e) => stepKey(e.data?.step));
  const fix = new Set(attempts.filter((a) => a.key === 'treat' && a.attempt > 1).map((a) => a.attempt));
  return { fix: fix.size, connection: events.filter((e) => e.event === 'tirion.retry').length };
}

// The status line of the live view, for the runs that are running now.
export function statusLine(run) {
  const { key, attempt } = stepKey(run.step);
  if (run.tirion?.retrying) return `Waiting to reach the model again for ${run.caseId}`;
  if (run.tirion?.role === 'second-opinion') return `Tirion is giving a second opinion on ${run.caseId}`;
  if (run.tirion) return `Tirion is working on ${run.caseId}, attempt ${attempt ?? 1}`;
  const label = STEPS.find((s) => s.key === key)?.label ?? 'start';
  return `The crew is on ${run.caseId}: ${label}`;
}

// The run that stands for a case: a running one, else the newest finished one, else the newest.
export function representativeRun(runs) {
  const newest = [...runs].sort((a, b) => b.runId.localeCompare(a.runId));
  const ended = new Set(['solved', 'unsolved', 'stopped']);
  return newest.find((r) => r.outcome === 'running') ?? newest.find((r) => ended.has(r.outcome)) ?? newest[0];
}

export function formatMs(ms) {
  if (ms === undefined || ms === null) return '';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs} s`;
  const mins = Math.floor(secs / 60);
  return mins < 60 ? `${mins} m ${secs % 60} s` : `${Math.floor(mins / 60)} h ${mins % 60} m`;
}

// One line of text for an event, for the ticker and the event list.
export function describeEvent({ event, data = {} }) {
  const parts = [data.step, data.role, data.outcome, data.reason, data.error, data.failure];
  if (data.summary?.verdict) parts.push(`verdict ${data.summary.verdict}`);
  if (event === 'step.finished') parts.push(formatMs(data.ms));
  if (event === 'bisect.result') parts.push(data.commit?.slice(0, 10) ?? data.inconclusive);
  const text = parts.filter(Boolean).join(' · ').replaceAll('\n', ' ');
  return text.length > 220 ? `${text.slice(0, 220)}…` : text;
}
