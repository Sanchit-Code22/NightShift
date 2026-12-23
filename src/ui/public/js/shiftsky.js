// The shift sky: a band whose x axis is the night. Positions are SVG attributes in percent
// and colours come from the style sheet, because the page allows no inline styles.
import { el, svg, swap, table } from './dom.js';
import { skyModel } from './sky.js';
import { STATUS_WORDS } from './model.js';

const TONES = { solved: 'success', unsolved: 'danger', stopped: 'neutral' };
const MARK_STEP = 10;

const pct = (x) => `${(x * 100).toFixed(3)}%`;
// A label at either end of the sky stays inside it.
function edgeOf(x) {
  if (x < 0.02) return 'start';
  return x > 0.98 ? 'end' : 'middle';
}
// Text near the right edge ends at its point instead of starting there.
const anchor = (x) => (x > 0.6 ? 'end' : 'start');

function glyph({ x, kind }, y) {
  const shape =
    kind === 'moon'
      ? [svg('path', { class: 'sky-moon', d: 'M9 1.5a6 6 0 1 0 3.5 9.8A5 5 0 0 1 9 1.5Z' })]
      : [svg('circle', { class: 'sky-sun', cx: 7, cy: 7, r: 3 }), svg('path', { class: 'sky-rays', d: 'M7 .5v2M7 11.5v2M.5 7h2M11.5 7h2M2.4 2.4l1.4 1.4M10.2 10.2l1.4 1.4M2.4 11.6l1.4-1.4M10.2 3.8l1.4-1.4' })];
  return svg('svg', { x: pct(x), y, overflow: 'visible' }, svg('g', { class: `sky-glyph ${kind}`, transform: 'translate(-7 0)' }, shape));
}

function scene(model, height) {
  const floor = height - 18;
  const { line } = model;
  return svg(
    'svg',
    { class: 'sky-scene', width: '100%', height, role: 'img', 'aria-label': model.summary },
    svg('defs', {}, svg('linearGradient', { id: 'sky-gradient' }, model.stops.map((s) => svg('stop', { offset: pct(s.at), class: `sky-${s.tone}` })))),
    svg('rect', { width: '100%', height: '100%', fill: 'url(#sky-gradient)' }),
    svg(
      'g',
      { class: 'sky-stars' },
      model.stars.map((s) => svg('circle', { cx: pct(s.x), cy: Math.round(4 + s.y * (floor - 30)), r: 0.5, opacity: s.opacity.toFixed(2) })),
    ),
    svg('rect', { class: 'sky-floor', y: floor, width: '100%', height: 18 }),
    model.ticks.map((t, i) => {
      // Narrow screens keep every second label; the last one always stays.
      const last = model.ticks.length - 1;
      const minor = i !== last && (i % 2 === 1 || last - i === 1);
      const edge = edgeOf(t.x);
      return svg('text', { class: minor ? 'sky-tick minor' : 'sky-tick', x: pct(t.x), y: height - 5, dx: { start: 4, end: -4, middle: 0 }[edge], 'text-anchor': edge }, t.label);
    }),
    line
      ? [
          svg('line', { class: 'sky-now-glow', x1: pct(line.x), x2: pct(line.x), y1: height - 40, y2: floor }),
          svg('line', { class: 'sky-now', x1: pct(line.x), x2: pct(line.x), y1: height - 40, y2: floor }),
          svg('text', { class: 'sky-now-label', x: pct(line.x), y: height - 30, dx: line.x > 0.6 ? -12 : 12, 'text-anchor': anchor(line.x) }, line.label),
        ]
      : undefined,
    model.glyph ? glyph(model.glyph, height - 55) : undefined,
  );
}

// The marks sit outside the image, so that each one can be reached and opened.
function marks(model, height) {
  const lane = height - 28;
  const levels = Math.floor((lane - 66) / MARK_STEP) + 1;
  return svg(
    'svg',
    { class: 'sky-marks', width: '100%', height },
    model.marks.map((m) => {
      const y = lane - (m.level % levels) * MARK_STEP;
      return svg(
        'a',
        { class: 'sky-mark', href: `#/run/${m.runId}`, 'aria-label': m.label, 'data-key': `mark-${m.runId}` },
        svg('circle', { class: TONES[m.outcome], cx: pct(m.x), cy: y, r: 4 }),
        svg('text', { class: 'sky-tip', x: pct(m.x), y: y - 10, 'text-anchor': anchor(m.x), 'aria-hidden': 'true' }, m.label),
      );
    }),
  );
}

// A red cross and line where the crew was killed, a green arrow and line where it took the work up again.
// They stand at different heights, because a resume often follows within a minute.
function drillMarks(model, height) {
  return model.drills.map((d) => {
    const y = height - (d.kind === 'kill' ? 57 : 42);
    const word = d.kind === 'kill' ? '✕ killed' : '↺ resumed';
    return svg(
      'g',
      { class: `sky-drill ${d.kind}` },
      svg('title', {}, d.label),
      svg('line', { x1: pct(d.x), x2: pct(d.x), y1: y + 4, y2: height - 18 }),
      svg('text', { x: pct(d.x), y, dx: d.x > 0.6 ? -4 : 4, 'text-anchor': anchor(d.x) }, word),
    );
  });
}

function textEquivalent(model) {
  const rows = model.marks.map((m) => el('tr', {}, [m.caseId, STATUS_WORDS[m.outcome], m.time, m.confidence ?? '–'].map((c) => el('td', {}, c))));
  return el('div', { class: 'sr-only' }, table('Finished cases of the shift', ['Case', 'Result', 'Finished', 'Confidence'], rows));
}

// height: 120 or 160. headline and below are shown over the sky and are filled by the page.
export function createSky({ height, headline, below }) {
  const picture = el('div', { class: 'sky-picture' });
  const remaining = el('p', { class: 'sky-remaining mono' });
  const root = el('div', { class: `sky h${height}` }, picture, el('div', { class: 'sky-words' }, headline, below), remaining);
  let drawn = '';

  // Redraws only when the picture changed, at most once a minute as time passes.
  function draw(details, now, drills, shift, runs) {
    const model = skyModel(details, now - (now % 60_000), drills, shift, runs);
    const signature = JSON.stringify(model);
    if (signature === drawn) return;
    drawn = signature;
    remaining.textContent = model.remaining ?? '';
    remaining.hidden = !model.remaining;
    const overlay = marks(model, height);
    overlay.append(...drillMarks(model, height));
    swap(picture, scene(model, height), overlay, textEquivalent(model));
  }

  return { root, draw };
}
