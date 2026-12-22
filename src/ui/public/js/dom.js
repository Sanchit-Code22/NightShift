// DOM helpers. All text goes in through textContent or text nodes, never as HTML.
import { diffLineKind } from './markdown.js';
import { formatMs } from './model.js';

const SVG = 'http://www.w3.org/2000/svg';

function fill(node, props, children) {
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined && value !== null) node.setAttribute(name, value);
  }
  node.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false && c !== ''));
  return node;
}

export const el = (tag, props = {}, ...children) => fill(document.createElement(tag), props, children);

const svg = (tag, props = {}, ...children) => fill(document.createElementNS(SVG, tag), props, children);

export const badge = (kind, text) => el('span', { class: `badge ${kind}` }, text);

export function logBadge(log) {
  if (log.ok) return badge('solved', `✓ log chain verified (${log.lines} events)`);
  const where = log.line ? ` at line ${log.line}` : '';
  return badge('unsolved', `✗ log chain NOT verified${where}: ${log.error}`);
}

export const resumedBadge = () => badge('warn', 'resumed after crash');

// The band of night totals, at the top of the live view and of the morning report.
export function totals(summary) {
  const items = [
    ['cases', summary.cases],
    ['solved', summary.solved],
    ['unsolved', summary.unsolved],
    ['stopped', summary.stopped],
    ['running', summary.running],
    ['interrupted', summary.interrupted],
    ['not run', summary.notRun],
    ['total time', formatMs(summary.totalMs)],
    ['Tirion runs', summary.tirionRuns],
    ['retries', summary.retries],
  ];
  return el('dl', { class: 'totals' }, items.map(([label, value]) => el('div', { class: label }, el('dt', {}, label), el('dd', {}, String(value)))));
}

export const runLink = (runId, text = runId) => el('a', { href: `#/run/${runId}`, class: 'mono' }, text);

export function gauge(score, outcome) {
  const value = score ?? 0;
  const circle = (cls, dash) => svg('circle', { class: cls, cx: 50, cy: 50, r: 42, pathLength: 100, 'stroke-dasharray': dash });
  return svg(
    'svg',
    { class: `gauge ${outcome}`, viewBox: '0 0 100 100', role: 'img', 'aria-label': score === null ? 'No confidence score yet' : `Confidence ${value} of 100` },
    circle('track', '100 0'),
    value > 0 ? circle('value', `${value} 100`) : undefined,
    svg('text', { x: 50, y: 55, class: 'score' }, score === null ? '–' : String(value)),
    svg('text', { x: 50, y: 70, class: 'unit' }, 'of 100'),
  );
}

export const codeBlock = (text, label) => el('pre', { tabindex: 0, 'aria-label': label }, el('code', {}, text));

export function diffBlock(diff) {
  const lines = diff.split('\n').map((line) => el('span', { class: `line ${diffLineKind(line)}` }, `${line}\n`));
  return el('pre', { class: 'diff', tabindex: 0, 'aria-label': 'Fix diff' }, el('code', {}, lines));
}

const TAGS = { bold: 'strong', code: 'code' };

const inlinePart = (p) => {
  if (p.type === 'break') return el('br');
  return TAGS[p.type] ? el(TAGS[p.type], {}, p.text) : p.text;
};

const inline = (parts) => parts.map(inlinePart);

const RENDER = {
  heading: (b) => el(`h${Math.min(b.level + 2, 6)}`, {}, inline(b.inline)),
  paragraph: (b) => el('p', {}, inline(b.inline)),
  list: (b) => el('ul', {}, b.items.map((item) => el('li', {}, inline(item)))),
  code: (b) => (b.lang === 'diff' ? diffBlock(b.text) : codeBlock(b.text, 'Code')),
  table: (b) =>
    el(
      'table',
      {},
      el('thead', {}, el('tr', {}, b.head.map((c) => el('th', { scope: 'col' }, inline(c))))),
      el('tbody', {}, b.rows.map((row) => el('tr', {}, row.map((c) => el('td', {}, inline(c)))))),
    ),
};

export const markdown = (blocks) => el('div', { class: 'markdown' }, blocks.map((b) => RENDER[b.type](b)));
