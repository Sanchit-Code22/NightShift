// Shift mode of "nightly": work unattended until a local time.
// Round 1: every case without a finished run. Round 2, while time remains: one new run for
// each case whose newest finished run is "unsolved". There is never a third round.
// Runs that a kill interrupted are resumed before anything else.
// With recheck, instead: one more fresh run of every case an earlier run solved.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { appendEvent } from './log.js';
import { assertNothingReadable } from './seal.js';
import { MODEL_UNAVAILABLE } from './steps.js';
import { caseIds, runCase, runsOfCase, stampedId, wasInterrupted } from './workflow.js';

const MINUTE = 60_000;
// A case is only started when its whole wall limit and this much more is left.
const MARGIN_MS = 5 * MINUTE;
const FAILURE_CHARS = 1500;
const SUMMARY_CHARS = 600;

// The next time the local clock shows HH:MM, strictly after now.
export function nextOccurrence(text, now) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text ?? '');
  if (!match) throw new Error(`--until must be a local time HH:MM, for example --until=06:00 (got "${text}")`);
  const at = new Date(now);
  at.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (at.getTime() <= now) {
    at.setDate(at.getDate() + 1);
    at.setHours(Number(match[1]), Number(match[2]), 0, 0);
  }
  return at.getTime();
}

// What a second try is told about the first one. It is kept in the new run's state.
export function notesFrom(previous) {
  const parts = [];
  if (previous.feedback) parts.push(`Last failed check:\n${previous.feedback.slice(0, FAILURE_CHARS)}`);
  for (const a of (previous.attempts ?? []).filter((x) => x?.summary)) {
    parts.push(`Attempt ${a.attempt} said:\n${a.summary.slice(0, SUMMARY_CHARS)}`);
  }
  return parts.join('\n\n') || undefined;
}

function interrupted(cfg, ids) {
  return ids.flatMap((caseId) => {
    const [latest] = runsOfCase(cfg.root, caseId);
    return latest && wasInterrupted(cfg.root, latest.runId) ? [{ caseId, resume: latest.runId, round: latest.round ?? 1 }] : [];
  });
}

// Pass p of the re-check: a fresh run of every case that an earlier normal run solved and that
// has fewer than p finished re-checks. No notes: a re-check must not see an earlier run.
// A re-check that was cut off is resumed by the 'resume' plan, not here.
// A safety cap: 10 passes of 47 cases is far more than one night.
export const MAX_RECHECK_PASSES = 10;

export function recheckRound(cfg, ids, pass) {
  return ids.flatMap((caseId) => {
    const runs = runsOfCase(cfg.root, caseId);
    if (!runs.some((r) => r.round !== 'recheck' && r.finished && r.outcome === 'solved')) return [];
    if (runs.filter((r) => r.round === 'recheck' && r.finished).length >= pass) return [];
    const previous = runs.find((r) => r.finished);
    return [{ caseId, second: { previousRunId: previous.runId, round: 'recheck', pass } }];
  });
}

function firstRound(cfg, ids) {
  return ids.flatMap((caseId) => {
    const runs = runsOfCase(cfg.root, caseId);
    return runs.some((r) => r.finished) ? [] : [{ caseId, resume: runs[0]?.runId }];
  });
}

// A second try that was cut off is resumed; a case that had one never gets another.
function secondRound(cfg, ids) {
  return ids.flatMap((caseId) => {
    const runs = runsOfCase(cfg.root, caseId).filter((r) => r.round !== 'recheck');
    const second = runs.find((r) => r.round === 2);
    if (second) return second.finished ? [] : [{ caseId, resume: second.runId }];
    const previous = runs.find((r) => r.finished);
    if (previous?.outcome !== 'unsolved') return [];
    return [{ caseId, second: { previousRunId: previous.runId, notes: notesFrom(previous) } }];
  });
}

// Per pass and per case: how many re-checks ran and how many solved the case again.
export function recheckTotals(results) {
  const done = results.filter((r) => r.round === 'recheck' && !r.error);
  const tally = (list) => ({ runs: list.length, solved: list.filter((r) => r.outcome === 'solved').length });
  const passes = [...new Set(done.map((r) => r.pass))].sort((a, b) => a - b);
  const cases = [...new Set(done.map((r) => r.caseId))].sort((a, b) => a.localeCompare(b));
  return {
    rechecks: passes.map((pass) => ({ pass, ...tally(done.filter((r) => r.pass === pass)) })),
    consistency: { solved: tally(done).solved, total: done.length, cases: Object.fromEntries(cases.map((id) => [id, { solved: tally(done.filter((r) => r.caseId === id)).solved, total: done.filter((r) => r.caseId === id).length }])) },
  };
}

function totalsOf(results, notStarted) {
  const latest = [...new Map(results.map((r) => [r.caseId, r])).values()];
  const count = (outcome) => latest.filter((r) => !r.error && r.outcome === outcome).length;
  const rechecked = results.some((r) => r.round === 'recheck' && !r.error);
  return {
    ...(rechecked && recheckTotals(results)),
    cases: latest.length,
    solved: count('solved'),
    unsolved: count('unsolved'),
    stopped: count('stopped'),
    failed: latest.filter((r) => r.error).length,
    secondTries: results.filter((r) => r.round === 2).length,
    notStarted: notStarted.length,
  };
}

export function summaryOf({ shiftId, totals, reason }) {
  return [
    `${shiftId}: ${reason ? `stopped (${reason})` : 'finished'}`,
    `${totals.cases} cases worked: ${totals.solved} solved, ${totals.unsolved} unsolved, ${totals.stopped} stopped, ${totals.failed} failed with an error`,
    `${totals.secondTries} second tries, ${totals.notStarted} not started`,
  ].join('\n');
}

export async function shift(cfg, { until, recheck = false }) {
  const end = nextOccurrence(until, cfg.now());
  if (!cfg.allowReadable) assertNothingReadable(cfg.root);
  const shiftId = stampedId('shift', cfg.now(), (id) => existsSync(join(cfg.root, 'runs', `${id}.jsonl`)));
  const path = join(cfg.root, 'runs', `${shiftId}.jsonl`);
  const log = (event, data) => appendEvent(path, event, data, () => new Date(cfg.now()));
  const ids = caseIds(cfg.root);
  const results = [];
  let notStarted = [];
  log('shift.started', { until: new Date(end).toISOString(), untilLocal: until, cases: ids.length, ...(recheck && { recheck }) });

  const stop = (reason, message) => {
    const totals = totalsOf(results, notStarted);
    log('shift.stopped', { reason, notStarted, totals });
    const error = new Error(message);
    error.shift = { shiftId, reason, totals, results };
    throw error;
  };

  const work = async (round, { caseId, resume, second }) => {
    try {
      const state = await runCase(cfg, { caseId, resume, second });
      results.push({ caseId, round, pass: state.pass, runId: state.runId, outcome: state.outcome, error: state.error });
      if (state.error) log('shift.case_failed', { caseId, runId: state.runId, error: state.error });
      return state;
    } catch (error) {
      const message = String(error?.message ?? error);
      results.push({ caseId, round, error: message });
      log('shift.case_failed', { caseId, error: message });
      return undefined;
    }
  };

  // Works through one queue; true when the shift must end (deadline or a stop).
  const runQueue = async (round, queue, pass) => {
    const label = pass === undefined ? {} : { pass };
    for (const [i, item] of queue.entries()) {
      const left = end - cfg.now();
      if (left < cfg.limits.wallMs + MARGIN_MS) {
        notStarted = queue.slice(i).map((q) => q.caseId);
        log('shift.deadline', { round, ...label, minutesLeft: Math.max(0, Math.ceil(left / MINUTE)), notStarted });
        break;
      }
      // Not an error of one case: with readable answers no case may run.
      try {
        if (!cfg.allowReadable) assertNothingReadable(cfg.root);
      } catch (error) {
        notStarted = queue.slice(i).map((q) => q.caseId);
        stop(error.message, error.message);
      }
      if (i === 0) log('shift.round', { round, ...label, cases: queue.length, caseIds: queue.map((q) => q.caseId) });
      const state = await work(item.round ?? round, item);
      if (state?.reason === MODEL_UNAVAILABLE) {
        notStarted = queue.slice(i + 1).map((q) => q.caseId);
        stop(MODEL_UNAVAILABLE, `model unavailable (case ${item.caseId}, run ${state.runId}): the provider failed after all retries; stopping the shift with ${notStarted.length} case(s) of round ${round} not started. Check Tirion's provider/sign-in, then run the shift again.`);
      }
    }
    return notStarted.length > 0;
  };

  const rounds = recheck ? [] : [[1, firstRound], [2, secondRound]];
  let ended = false;
  for (const [round, plan] of [['resume', interrupted], ...rounds]) {
    // A resumed run that failed again is not tried once more by the first round.
    const queue = plan(cfg, ids).filter((q) => round !== 1 || !results.some((r) => r.caseId === q.caseId));
    if ((ended = await runQueue(round, queue))) break;
  }
  // Pass after pass until the deadline (at most MAX_RECHECK_PASSES). A pass with nothing left to run is skipped:
  // after a restart the numbering begins at 1 again and the passes already finished come back empty.
  // A pass in which every run failed with an error ends the shift too: it would only repeat.
  for (let pass = 1; recheck && !ended && pass <= (cfg.limits.recheckPasses ?? MAX_RECHECK_PASSES); pass++) {
    const queue = recheckRound(cfg, ids, pass);
    if (queue.length === 0) continue;
    const before = results.length;
    ended = await runQueue('recheck', queue, pass);
    const ran = results.slice(before);
    if (ran.length > 0 && ran.every((r) => r.error)) break;
  }
  const totals = totalsOf(results, notStarted);
  log('shift.finished', { totals });
  return { shiftId, totals, results };
}
