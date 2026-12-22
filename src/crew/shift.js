// Shift mode of "nightly": work unattended until a local time.
// Round 1: every case without a finished run. Round 2, while time remains: one new run for
// each case whose newest finished run is "unsolved". There is never a third round.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { appendEvent } from './log.js';
import { assertNothingReadable } from './seal.js';
import { MODEL_UNAVAILABLE } from './steps.js';
import { caseIds, runCase, runsOfCase, stampedId } from './workflow.js';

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

function firstRound(cfg, ids) {
  return ids.flatMap((caseId) => {
    const runs = runsOfCase(cfg.root, caseId);
    return runs.some((r) => r.finished) ? [] : [{ caseId, resume: runs[0]?.runId }];
  });
}

// A second try that was cut off is resumed; a case that had one never gets another.
function secondRound(cfg, ids) {
  return ids.flatMap((caseId) => {
    const runs = runsOfCase(cfg.root, caseId);
    const second = runs.find((r) => r.round === 2);
    if (second) return second.finished ? [] : [{ caseId, resume: second.runId }];
    const previous = runs.find((r) => r.finished);
    if (previous?.outcome !== 'unsolved') return [];
    return [{ caseId, second: { previousRunId: previous.runId, notes: notesFrom(previous) } }];
  });
}

function totalsOf(results, notStarted) {
  const latest = [...new Map(results.map((r) => [r.caseId, r])).values()];
  const count = (outcome) => latest.filter((r) => !r.error && r.outcome === outcome).length;
  return {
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

export async function shift(cfg, { until }) {
  const end = nextOccurrence(until, cfg.now());
  if (!cfg.allowReadable) assertNothingReadable(cfg.root);
  const shiftId = stampedId('shift', cfg.now(), (id) => existsSync(join(cfg.root, 'runs', `${id}.jsonl`)));
  const path = join(cfg.root, 'runs', `${shiftId}.jsonl`);
  const log = (event, data) => appendEvent(path, event, data, () => new Date(cfg.now()));
  const ids = caseIds(cfg.root);
  const results = [];
  let notStarted = [];
  log('shift.started', { until: new Date(end).toISOString(), untilLocal: until, cases: ids.length });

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
      results.push({ caseId, round, runId: state.runId, outcome: state.outcome, error: state.error });
      if (state.error) log('shift.case_failed', { caseId, runId: state.runId, error: state.error });
      return state;
    } catch (error) {
      const message = String(error?.message ?? error);
      results.push({ caseId, round, error: message });
      log('shift.case_failed', { caseId, error: message });
      return undefined;
    }
  };

  for (const [round, plan] of [[1, firstRound], [2, secondRound]]) {
    const queue = plan(cfg, ids);
    for (const [i, item] of queue.entries()) {
      const left = end - cfg.now();
      if (left < cfg.limits.wallMs + MARGIN_MS) {
        notStarted = queue.slice(i).map((q) => q.caseId);
        log('shift.deadline', { round, minutesLeft: Math.max(0, Math.ceil(left / MINUTE)), notStarted });
        break;
      }
      // Not an error of one case: with readable answers no case may run.
      try {
        if (!cfg.allowReadable) assertNothingReadable(cfg.root);
      } catch (error) {
        notStarted = queue.slice(i).map((q) => q.caseId);
        stop(error.message, error.message);
      }
      if (i === 0) log('shift.round', { round, cases: queue.length, caseIds: queue.map((q) => q.caseId) });
      const state = await work(round, item);
      if (state?.reason === MODEL_UNAVAILABLE) {
        notStarted = queue.slice(i + 1).map((q) => q.caseId);
        stop(MODEL_UNAVAILABLE, `model unavailable (case ${item.caseId}, run ${state.runId}): the provider failed after all retries; stopping the shift with ${notStarted.length} case(s) of round ${round} not started. Check Tirion's provider/sign-in, then run the shift again.`);
      }
    }
    if (notStarted.length > 0) break;
  }
  const totals = totalsOf(results, notStarted);
  log('shift.finished', { totals });
  return { shiftId, totals, results };
}
