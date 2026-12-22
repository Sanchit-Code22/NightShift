// Pure functions for the shift sky: which night, its time window and what is drawn on it.
// Every position is a share (0 to 1) of the window.
import { doingCase, shortMs } from './model.js';
import { resumedFrom } from './night.js';

const HOUR = 60 * 60 * 1000;
const MAX_STARS = 40;
// Marks closer than this share of the width would overlap, so they stack.
const MARK_GAP = 0.015;
const RESULTS = new Set(['solved', 'unsolved', 'stopped']);

export const hhmm = (when) => new Date(when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const clockHour = (when) => new Date(when).getHours() + new Date(when).getMinutes() / 60;

// The evening a moment belongs to: before 06:00 it is still the evening before.
function nightOf(when) {
  const day = new Date(when - 6 * HOUR);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

// Each event with its night. A run keeps the night it started in, even past 06:00, until it is resumed.
function stamp(events) {
  let night;
  return events.map((entry) => {
    const at = Date.parse(entry.ts);
    if (night === undefined || entry.event === 'run.resumed') night = nightOf(at);
    return { at, night };
  });
}

// The window of a logged shift: from its start (whole hour) to the time it was told to stop, or later if work went on.
function loggedWindow(shift, times, now, running) {
  const from = new Date(shift.startedAt);
  from.setMinutes(0, 0, 0);
  const to = times.filter((t) => t >= shift.startedAt).reduce((a, b) => Math.max(a, b), running ? Math.max(shift.until, now) : shift.until);
  return { from: from.getTime(), to, end: shift.until, worked: true };
}

// From the first event of the latest night (whole hour) to 06:00, or later if work went on.
// runs: one event list for each run. end is that 06:00.
// shift: the latest logged shift. It sets the window, unless a run was started by hand after it.
export function shiftWindow(runs, now, running = false, shift = undefined) {
  const stamped = runs.flatMap(stamp);
  const latest = stamped.reduce((a, b) => Math.max(a, b.at), 0);
  if (shift && latest <= Math.max(shift.until, shift.endedAt) + HOUR) return loggedWindow(shift, stamped.map((s) => s.at), now, running);
  const night = stamped.length > 0 ? stamped.reduce((a, b) => Math.max(a, b.night), 0) : nightOf(now);
  const times = stamped.filter((s) => s.night === night).map((s) => s.at);
  const start = new Date(times.length > 0 ? times.reduce((a, b) => Math.min(a, b)) : night);
  if (times.length > 0) start.setMinutes(0, 0, 0);
  else start.setHours(22);
  const six = new Date(start);
  six.setHours(6, 0, 0, 0);
  if (six <= start) six.setDate(six.getDate() + 1);
  const end = six.getTime();
  const to = times.reduce((a, b) => Math.max(a, b), running ? Math.max(end, now) : end);
  return { from: start.getTime(), to, end, worked: times.length > 0 };
}

// Last night's shift has ended and tonight's (22:00) has not begun.
export function shiftOver(runs, now, shift) {
  const { end, worked } = shiftWindow(runs, now, false, shift);
  const tonight = new Date(end);
  tonight.setHours(22);
  return worked && now >= end && now < tonight.getTime();
}

function skyTone(when) {
  const h = clockHour(when);
  if (h >= 23 || h <= 3) return 'deep';
  if (h === 6) return 'dawn';
  return h >= 5 && h < 18 ? 'predawn' : 'dusk';
}

// The gradient: a stop at each whole hour, and one at 05:45 so that the dawn stays thin.
function skyStops(from, to) {
  const times = [from];
  const next = new Date(from);
  next.setMinutes(0, 0, 0);
  for (let t = next.getTime() + HOUR; t < to; t += HOUR) {
    if (new Date(t).getHours() === 6) times.push(t - HOUR / 4);
    times.push(t);
  }
  if (new Date(to).getHours() === 6 && to - HOUR / 4 > times.at(-1)) times.push(to - HOUR / 4);
  times.push(to);
  return times.map((t) => ({ at: (t - from) / (to - from), tone: skyTone(t) }));
}

// The same night always has the same stars, and none where it is getting light.
export function stars(seed, from, to) {
  let state = 2166136261;
  for (const char of String(seed)) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0; // stays a 32-bit integer
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const points = Array.from({ length: MAX_STARS }, () => ({ x: random(), y: random(), opacity: 0.3 + random() * 0.3 }));
  return points.filter(({ x }) => {
    const h = clockHour(from + x * (to - from));
    return h >= 18 || h < 5;
  });
}

// One mark for each finished case, at its finish time; level counts up where marks collide.
function marksOf(details, from, to) {
  const finished = details
    .map((d) => d.run)
    .filter((r) => RESULTS.has(r.outcome) && Date.parse(r.finishedAt) >= from && Date.parse(r.finishedAt) <= to)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  const levels = [];
  return finished.map((r) => {
    const x = (Date.parse(r.finishedAt) - from) / (to - from);
    let level = levels.findIndex((last) => x - last >= MARK_GAP);
    if (level < 0) level = levels.length;
    levels[level] = x;
    const time = hhmm(r.finishedAt);
    const score = Number.isFinite(r.confidence) ? `, confidence ${r.confidence}` : '';
    return { runId: r.runId, caseId: r.caseId, outcome: r.outcome, x, level, time, confidence: r.confidence, label: `${r.caseId} ${r.outcome} at ${time}${score}` };
  });
}

const DRILL_KINDS = { 'drill.kill': 'kill', 'drill.resumed': 'resumed' };

// The kills and resumes of supervised shifts that fall in the window.
function drillsOf(drills, from, to) {
  return drills
    .flatMap((d) => d.events)
    .filter((e) => DRILL_KINDS[e.event] && Date.parse(e.ts) >= from && Date.parse(e.ts) <= to)
    .map((e) => {
      const kind = DRILL_KINDS[e.event];
      return mark(kind, e.ts, e.data?.fromSuperstep, from, to);
    });
}

function mark(kind, ts, step, from, to) {
  const how = Number.isInteger(step) ? `. ${resumedFrom(step)}` : '';
  const label = kind === 'kill' ? `crew killed at ${hhmm(ts)}` : `crew resumed at ${hhmm(ts)}${how}`;
  return { kind, x: (Date.parse(ts) - from) / (to - from), label };
}

// The crashes the case logs show, except those a supervised shift already has on record.
function crashMarks(runs, drills, from, to) {
  const drilled = new Set(drills.flatMap((d) => d.events).filter((e) => e.event === 'drill.kill').map((e) => e.data?.runId));
  const crashes = runs.filter((run) => !drilled.has(run.runId)).flatMap((run) => run.crashes ?? []);
  return crashes
    .flatMap((c) => [['kill', c.stoppedAt], ['resumed', c.resumedAt, c.fromSuperstep]])
    .filter(([, ts]) => Date.parse(ts) >= from && Date.parse(ts) <= to)
    .map(([kind, ts, step]) => mark(kind, ts, step, from, to));
}

function hourTicks(from, to) {
  const every = Math.ceil((to - from) / HOUR / 12) * HOUR;
  const ticks = [];
  for (let t = from; t <= to; t += every) ticks.push({ x: (t - from) / (to - from), label: hhmm(t) });
  return ticks;
}

function summaryOf(from, to, marks, line, remaining, drills) {
  const count = (outcome) => marks.filter((m) => m.outcome === outcome).length;
  const results = `${count('solved')} solved, ${count('unsolved')} unsolved, ${count('stopped')} stopped`;
  const parts = [`Shift from ${hhmm(from)} to ${hhmm(to)}`, `Finished: ${results}`, ...drills.map((d) => d.label), line?.label, remaining];
  return `${parts.filter(Boolean).join('. ')}.`;
}

// Everything the band shows. details: one { run, events } for each case. drills: supervisor logs.
// shift: the latest logged shift. runs: every run, because a crash can be in a run that does not stand for its case.
export function skyModel(details, now, drills = [], shift = undefined, runs = details.map((d) => d.run)) {
  const running = details.map((d) => d.run).filter((r) => r.outcome === 'running');
  const { from, to, end } = shiftWindow(details.map((d) => d.events), now, running.length > 0, shift);
  const inside = now >= from && now <= to;
  const x = (now - from) / (to - from);
  const h = clockHour(now);
  const marks = marksOf(details, from, to);
  const doing = running.map((r) => doingCase(r).replace(/^./, (first) => first.toLowerCase()));
  const line = inside && running.length > 0 ? { x, label: `now ${hhmm(now)}, ${doing.join(' and ')}` } : undefined;
  const left = end - now;
  const remaining = inside && left > 0 ? `${shortMs(Math.ceil(left / 60_000) * 60_000)} until ${hhmm(end)}` : undefined;
  const killed = [...drillsOf(drills, from, to), ...crashMarks(runs, drills, from, to)];
  return {
    from,
    to,
    stops: skyStops(from, to),
    stars: stars(nightOf(from), from, to),
    ticks: hourTicks(from, to),
    marks,
    drills: killed,
    line,
    glyph: inside ? { x, kind: h >= 5 && h < 18 ? 'sun' : 'moon' } : undefined,
    remaining,
    summary: summaryOf(from, to, marks, line, remaining, killed),
  };
}
