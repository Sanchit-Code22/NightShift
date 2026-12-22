// Pure functions about the crew at work: hand-offs, what each member is doing, feed lines
// and figures. Used by the server and the browser, so it must not touch files or the DOM.
import { COORDINATOR, CREW, WORKERS, memberById, memberOfEvent, memberOfStep, signedName } from './crew.js';
import { MAX_ATTEMPTS, STATUS_WORDS, stepKey } from './model.js';

const files = (n) => `${n} ${n === 1 ? 'file' : 'files'}`;

const short = (text) => {
  const line = String(text ?? '').replaceAll('\n', ' ');
  return line.length > 140 ? `${line.slice(0, 140)}…` : line;
};

function fixWords(summary, state) {
  if (summary.limit) return `No fix: ${summary.limit}`;
  if (summary.status && summary.status !== 'succeeded') return 'Tirion call failed';
  const count = summary.files ?? (summary.commit && state?.fix?.commit === summary.commit ? state.fix.changedFiles?.length : undefined);
  return count === undefined ? 'Fix ready' : `Fix ready: ${files(count)}`;
}

function secondWords({ verdict, modified, limit }) {
  if (limit) return `Not checked: ${limit}`;
  if (modified) return 'Changed files; changes reverted';
  if (verdict === 'HOLDS') return 'Could not break the fix';
  return verdict === 'BROKEN' ? 'Broke the fix' : 'Could not check';
}

function bisectWords({ commit, olderThanHistory }) {
  if (commit) return `First bad commit ${commit.slice(0, 10)}`;
  return olderThanHistory ? 'Older than the history' : 'Bisect inconclusive';
}

const RESULTS = {
  intake: () => 'Workspace ready',
  reproducer: (s, state) => {
    if (!s.reproduced) return 'Not reproduced';
    return state?.reproOutput?.startsWith('FAIL: output differs') ? 'Reproduced: output differs' : 'Reproduced';
  },
  'time-of-death': bisectWords,
  surgeon: fixWords,
  verifier: (s, state, attempt) => (s.verified ? 'Tests pass' : `Rejected attempt ${attempt ?? s.attempt ?? 1}`),
  'second-opinion': secondWords,
  reporter: () => 'Report written',
};

// What a member brought back, in a few words.
export const resultWords = (memberId, summary, state, attempt) => RESULTS[memberId]?.(summary ?? {}, state, attempt) ?? '';

function handoffStatus(summary = {}) {
  if (summary.verified === false || summary.reproduced === false || summary.limit) return 'failed';
  const doubtful = summary.inconclusive || ['UNKNOWN', 'COULD_NOT_CHECK', 'BROKEN'].includes(summary.verdict);
  return doubtful ? 'warning' : 'done';
}

// One hand-off for each time a member took over, in order. status is the run's status.
export function handoffs(events, status, state, now = Date.now()) {
  const list = [];
  let open;
  const close = (end, values) => {
    if (!open) return;
    Object.assign(open, { ms: Math.max(0, end - open.start), ...values });
    open = undefined;
  };
  let last;
  for (const entry of events) {
    const at = Date.parse(entry.ts);
    const data = entry.data ?? {};
    if (entry.event === 'run.resumed') {
      close(last ?? at, { status: 'failed', result: 'Cut off; started again after a restart', finished: false });
    } else if (entry.event === 'step.started') {
      const { attempt } = stepKey(data.step);
      open = { member: memberOfStep(data.step).id, step: data.step, attempt, start: at, status: 'running', result: '', finished: false, calls: [] };
      list.push(open);
    } else if (entry.event === 'tirion.started') {
      open?.calls.push({ run: data.run, role: data.role });
    } else if (entry.event === 'step.finished' && open) {
      const values = { status: handoffStatus(data.summary), result: resultWords(open.member, data.summary, state, open.attempt), summary: data.summary ?? {}, finished: true };
      close(at, data.ms === undefined ? values : { ...values, ms: data.ms });
    } else if (entry.event === 'step.failed') {
      close(at, { status: 'failed', result: `Failed: ${short(data.error)}`, finished: false });
    }
    last = at;
  }
  if (open) {
    if (status === 'running') open.ms = Math.max(0, now - open.start);
    else close(last, { status: 'failed', result: 'Did not finish' });
  }
  return list;
}

// What the member at work in a running run is doing: "is writing a fix, attempt 2 of 3".
export function liveAction(run) {
  const worker = memberOfStep(run.step);
  if (worker === COORDINATOR) return 'is handing over the work';
  if (run.tirion?.retrying) return 'is waiting to reach the model';
  const { attempt } = stepKey(run.step);
  if (worker.id === 'verifier') return `${worker.doing} attempt ${attempt ?? 1} of ${MAX_ATTEMPTS}`;
  return attempt ? `${worker.doing}, attempt ${attempt} of ${MAX_ATTEMPTS}` : worker.doing;
}

// The hand-off chain of one running run: the workers in order, with their last result.
export function chain({ run, events, state }) {
  const done = handoffs(events, run.outcome, state);
  return WORKERS.map((worker) => {
    const step = run.steps.find((s) => s.key === worker.step);
    const latest = done.findLast((h) => h.member === worker.id && h.status !== 'running');
    const status = step?.status ?? 'pending';
    return {
      member: worker,
      status,
      action: status === 'running' ? `${worker.name} ${liveAction(run)}` : undefined,
      result: status === 'running' || status === 'pending' ? undefined : latest?.result,
    };
  });
}

const minutes = (ms) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))}s` : `${Math.floor(ms / 60_000)}m`);

const clockOf = (when) => new Date(when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const ENDED = new Set(['solved', 'unsolved', 'stopped']);

// The Coordinator's line. caseRuns: the run that stands for each case (undefined while queued).
function shiftLine(caseRuns, runs) {
  const ended = caseRuns.filter((r) => r && ENDED.has(r.outcome)).length;
  const saved = runs.map((r) => r.checkpointAt).filter(Boolean).sort((a, b) => a.localeCompare(b)).at(-1);
  const checkpoint = saved ? ` · checkpoint saved ${clockOf(saved)}` : '';
  return `Shift: ${ended} of ${caseRuns.length} ${caseRuns.length === 1 ? 'case' : 'cases'}${checkpoint}`;
}

function workerStatus(worker, active, now) {
  for (const run of active) {
    if (memberOfStep(run.step) !== worker) continue;
    const step = run.steps.find((s) => s.key === worker.step);
    if (step?.status !== 'running') continue;
    return { working: true, text: `Working on ${run.caseId} · ${minutes(now - Date.parse(step.since))}` };
  }
  for (const run of active) {
    const holder = memberOfStep(run.step);
    const upcoming = run.steps.find((s) => s.key === worker.step)?.status === 'pending';
    if (upcoming && holder !== COORDINATOR && holder !== worker) return { working: false, text: `Waiting for ${holder.name}` };
  }
  return { working: false, text: 'Idle' };
}

// What every member is doing now, the Coordinator first.
export function rosterStatus(caseRuns, runs, now) {
  const active = runs.filter((r) => r.outcome === 'running');
  return CREW.map((m) => ({
    member: m,
    ...(m === COORDINATOR ? { working: active.length > 0, text: shiftLine(caseRuns, runs) } : workerStatus(m, active, now)),
  }));
}

function rejection(failure = '') {
  if (failure.startsWith('repro test did not pass')) return 'repro test still fails';
  if (failure.startsWith('do not change test files')) return 'it changed test files';
  return short(failure.split('\n')[0]) || 'the tests failed';
}

const word = (outcome) => STATUS_WORDS[outcome]?.toLowerCase() ?? 'ended';

const STARTED = {
  intake: (c) => `started reading ${c}`,
  reproducer: (c) => `started the repro test for ${c}`,
  'time-of-death': (c) => `started looking for the first bad commit of ${c}`,
  surgeon: (c) => `took over ${c}`,
  verifier: (c, attempt) => `started checking attempt ${attempt ?? 1} on ${c}`,
  'second-opinion': (c) => `took over ${c}`,
  reporter: (c) => `started the report on ${c}`,
};

const second = (d) => d.role === 'second-opinion';

const SENTENCES = {
  'run.started': (d, c) => `opened ${c}`,
  'run.resumed': (d, c, { reopened }) => {
    if (reopened) return `opened ${c} again`;
    return Number.isInteger(d.fromSuperstep) ? `resumed ${c} from checkpoint after a crash` : `restarted ${c} from the beginning after a crash`;
  },
  'run.finished': (d, c) => `finished ${c}: ${word(d.outcome)}`,
  'run.failed': (d, c) => `saw ${c} break off: ${short(d.error)}`,
  'case.ended': (d, c) => `closed ${c} as ${word(d.outcome)}: ${short(d.reason)}`,
  'step.started': (d, c, { member }) => STARTED[member.id]?.(c, stepKey(d.step).attempt) ?? `started a step on ${c}`,
  'step.finished': (d, c, { member }) => {
    const result = resultWords(member.id, d.summary, undefined, stepKey(d.step).attempt);
    return `handed back ${c}: ${result.charAt(0).toLowerCase()}${result.slice(1)}`;
  },
  'step.failed': (d, c) => `failed on ${c}: ${short(d.error)}`,
  'tirion.started': (d, c) => (second(d) ? `started trying to break the fix on ${c}` : `started a fix on ${c}`),
  'tirion.finished': (d, c) => {
    if (d.timedOut) return `ran out of time on ${c}`;
    return second(d) ? `returned a second opinion on ${c}` : `returned a fix for ${c}`;
  },
  'tirion.retry': (d, c) => `could not reach the model for ${c}, trying again`,
  'tirion.permissions': (d, c) => `asked for permission on ${c}: ${d.auto_approved ?? 0} approved, ${d.denied ?? 0} denied`,
  'bisect.result': (d, c) => {
    if (d.commit) return `found the time of death of ${c}: commit ${d.commit.slice(0, 10)}`;
    return d.olderThanHistory ? `found that the bug in ${c} is older than the history` : `could not pin down the time of death of ${c}`;
  },
  'verify.failed': (d) => `rejected attempt ${d.attempt ?? 1}: ${rejection(d.failure)}`,
  'report.written': (d, c) => `wrote the report on ${c}`,
  'shift.started': (d) => `started the night shift: ${cases(d.cases)}, until ${d.untilLocal}`,
  'shift.round': (d) => {
    if (d.round === 'resume') return `is resuming ${cases(d.cases)} after a crash`;
    if (d.round === 'recheck') return `started the re-check: ${cases(d.cases)} solved before, run again`;
    if (d.round === 2) return `started round 2: ${d.cases} unsolved ${d.cases === 1 ? 'case gets' : 'cases get'} a second try`;
    return `started round ${d.round}: ${cases(d.cases)}`;
  },
  'shift.deadline': (d) => `stopped starting new cases: ${d.minutesLeft} ${d.minutesLeft === 1 ? 'minute' : 'minutes'} left`,
  'shift.case_failed': (d) => `could not run ${d.caseId}: ${short(d.error)}`,
  'shift.stopped': (d) => `stopped the shift: ${short(d.reason)}`,
  'shift.finished': ({ totals }) => `finished the shift: ${totals?.solved ?? 0} solved, ${totals?.unsolved ?? 0} unsolved, ${totals?.stopped ?? 0} stopped`,
};

const cases = (n) => `${n} ${n === 1 ? 'case' : 'cases'}`;

// One activity line: who did it and what. reopened: the run had finished before this resume.
export function teamLine(entry, caseId, reopened = false) {
  const member = memberOfEvent(entry);
  const say = Object.hasOwn(SENTENCES, entry.event) ? SENTENCES[entry.event] : (d, c) => `noted an event on ${c}`;
  return { member, name: signedName(member), text: say(entry.data ?? {}, caseId, { member, reopened }) };
}

const mean = (list) => (list.length > 0 ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
const count = (list, test) => list.filter(test).length;

const FIGURES = {
  intake: (list) => `Cases prepared ${count(list, (h) => h.status === 'done')}/${list.length}`,
  reproducer: (list) => `Bugs reproduced ${count(list, (h) => h.summary.reproduced)}/${list.length}`,
  'time-of-death': (list) => `First bad commit found ${count(list, (h) => h.summary.commit)}/${list.length}`,
  surgeon: (list, verified) => {
    const first = verified.filter((h) => h.attempt === 1);
    return `Fixes accepted on first attempt ${count(first, (h) => h.summary.verified)}/${first.length}`;
  },
  verifier: (list) => `Attempts rejected ${count(list, (h) => h.summary.verified === false)}`,
  'second-opinion': (list) => `Fixes broken ${count(list, (h) => h.summary.verdict === 'BROKEN')}`,
  reporter: (list) => `Reports written ${list.length}`,
};

// Each member's figures over the given runs: [{ run, state, events }].
export function crewStats(records) {
  const all = records.flatMap(({ run, state, events }) =>
    handoffs(events, run.outcome, state).map((h) => ({ ...h, caseId: run.caseId })),
  );
  const finished = all.filter((h) => h.finished && !h.summary.limit);
  const verified = finished.filter((h) => h.member === 'verifier' && 'verified' in h.summary);
  const cases = (list) => new Set(list.map((h) => h.caseId)).size;
  const resumes = records.reduce((n, { events }) => n + count(events, (e) => e.event === 'run.resumed'), 0);
  const coordinator = {
    id: COORDINATOR.id,
    cases: new Set(records.map((r) => r.run.caseId)).size,
    figure: `Runs finished ${count(records, (r) => ENDED.has(r.run.outcome))}/${records.length}, resumed ${resumes} ${resumes === 1 ? 'time' : 'times'}`,
    averageMs: null,
  };
  return [
    coordinator,
    ...WORKERS.map(({ id }) => {
      const list = finished.filter((h) => h.member === id);
      return { id, cases: cases(all.filter((h) => h.member === id)), figure: FIGURES[id](list, verified), averageMs: mean(list.map((h) => h.ms)) };
    }),
  ];
}

export const statsById = (stats) => new Map(stats.map((s) => [memberById(s.id).id, s]));
