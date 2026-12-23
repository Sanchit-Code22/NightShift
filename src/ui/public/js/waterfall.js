// A trace waterfall: one row per case (or per step), bars on a wall-clock axis.
// Positions are percentages, so it follows the width of the page.
import { clock, el, svg, table } from './dom.js';
import { formatMs } from './model.js';

const HEIGHT = 28;
const RESULTS = { done: 'finished', failed: 'failed', warning: 'finished with a warning', running: 'running' };

const share = (axis, ms) => (ms / (axis.to - axis.from)) * 100;
const left = (axis, t) => `${share(axis, t - axis.from).toFixed(3)}%`;
const width = (axis, s) => `${Math.max(share(axis, s.end - s.start), 0.3).toFixed(3)}%`;

const describe = (s) => `${s.label}: ${RESULTS[s.status]}, ${formatMs(s.end - s.start)}`;

function bar(axis, s) {
  const grows = s.running ? { 'data-grows': s.start } : {};
  return svg(
    'svg',
    { x: left(axis, s.start), y: 8, width: width(axis, s), height: 12, ...grows, class: `bar ${s.status}${s.member ? ` m-${s.member}` : ''}` },
    svg('title', {}, describe(s)),
    svg('rect', { width: '100%', height: '100%', rx: 2 }),
    s.running ? svg('rect', { class: 'live-end', x: '100%', y: 0, width: 3, height: 12, transform: 'translate(-3)' }) : undefined,
  );
}

// Where the crew was killed: a cross on a red line.
function killMark(axis, at) {
  return svg(
    'svg',
    { x: left(axis, at), y: 0, overflow: 'visible', class: 'kill-mark' },
    svg('title', {}, `Crew killed at ${clock(at, true)}`),
    svg('line', { x1: 0, x2: 0, y1: 2, y2: HEIGHT - 2 }),
    svg('path', { d: 'M-4 1 4 9M4 1-4 9' }),
  );
}

function marker(axis, resume) {
  return svg(
    'svg',
    { x: left(axis, resume.at), y: 0, overflow: 'visible', class: 'resume-mark' },
    svg('title', {}, resume.note),
    svg('line', { x1: 0, x2: 0, y1: 2, y2: HEIGHT - 2 }),
    svg('path', { d: 'M0 1 4 5 0 9-4 5Z' }),
  );
}

const gridLines = (axis) => axis.ticks.map((t) => svg('line', { class: 'grid', x1: left(axis, t), x2: left(axis, t), y1: 0, y2: HEIGHT }));

function axisRow(axis, extra) {
  const labels = axis.ticks.map((t) => svg('text', { x: left(axis, t), y: 15, dx: 4 }, clock(t, axis.every < 60_000)));
  return el('div', { class: 'wf-row wf-axis', 'aria-hidden': 'true' }, el('span', { class: 'wf-label' }), svg('svg', { width: '100%', height: 22 }, labels), extra ? el('span', { class: 'wf-extra' }) : undefined);
}

function laneRow(axis, lane) {
  const label = lane.href ? el('a', { class: 'wf-label mono', href: lane.href, 'data-key': `lane-${lane.id}` }, lane.label) : el('span', { class: 'wf-label muted' }, lane.label);
  const track = svg(
    'svg',
    { width: '100%', height: HEIGHT, 'aria-hidden': 'true' },
    gridLines(axis),
    lane.segments.map((s) => bar(axis, s)),
    lane.resumes.map((r) => [killMark(axis, r.killedAt), marker(axis, r)]),
  );
  const node = el('div', { class: `wf-row${lane.href ? ' clickable' : ''}` }, label, track, lane.extra ? el('span', { class: 'wf-extra mono' }, lane.extra) : undefined);
  if (lane.href) node.addEventListener('click', () => (location.hash = lane.href));
  return node;
}

function textEquivalent(lanes) {
  const rows = lanes.flatMap((lane) => [
    ...lane.segments.map((s) => [lane.id, s.label, clock(s.start, true), formatMs(s.end - s.start), RESULTS[s.status]]),
    ...lane.resumes.flatMap((r) => [[lane.id, 'Crew killed', clock(r.killedAt, true), '', ''], [lane.id, r.note, clock(r.at, true), '', '']]),
  ]);
  return el(
    'div',
    { class: 'sr-only' },
    table('Timeline as a table', ['Row', 'Step', 'Started', 'Duration', 'Result'], rows.map((cells) => el('tr', {}, cells.map((c) => el('td', {}, c))))),
  );
}

// lanes: [{ id, label, href?, segments, resumes, extra? }]
export function waterfall(axis, lanes) {
  const root = el('div', { class: 'waterfall' }, el('div', { class: 'wf-scroll' }, axisRow(axis, lanes.some((lane) => lane.extra)), lanes.map((lane) => laneRow(axis, lane))), textEquivalent(lanes));
  // Lengthens the running bars. Answers false when now has left the axis.
  const advance = (now) => {
    for (const node of root.querySelectorAll('[data-grows]')) node.setAttribute('width', width(axis, { start: Number(node.dataset.grows), end: now }));
    return now < axis.to;
  };
  return { root, advance };
}
