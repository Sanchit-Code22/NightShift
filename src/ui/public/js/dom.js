// DOM helpers. All text goes in through textContent or text nodes, never as HTML.
import { icon } from './icons.js';
import { STATUS_WORDS, VERDICT_WORDS } from './model.js';

const SVG = 'http://www.w3.org/2000/svg';

function fill(node, props, children) {
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(name, value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== undefined && c !== null && c !== false && c !== ''));
  return node;
}

export const el = (tag, props = {}, ...children) => fill(document.createElement(tag), props, children);

export const svg = (tag, props = {}, ...children) => fill(document.createElementNS(SVG, tag), props, children);

export const clock = (when, seconds = false) =>
  new Date(when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });

export const shiftTime = (when) => `${new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${clock(when)}`;

export const time = (when, seconds = false) => (when ? el('time', { datetime: when, class: 'mono' }, clock(when, seconds)) : el('span', { class: 'muted' }, '–'));

export const runLink = (runId, text = runId, key = undefined) => el('a', { href: `#/run/${runId}`, 'data-key': key }, text);

const STATUS_STYLE = {
  solved: ['check-circle', 'success'],
  unsolved: ['x-circle', 'danger'],
  stopped: ['minus-circle', 'neutral'],
  running: ['loader', 'running'],
  interrupted: ['alert-triangle', 'warning'],
  queued: ['circle', 'neutral'],
};

export const badge = (iconName, tone, text) => el('span', { class: 'badge' }, icon(iconName, tone), text);

export const statusBadge = (status) => badge(...(STATUS_STYLE[status] ?? STATUS_STYLE.queued), STATUS_WORDS[status] ?? status);

// Marks a run of the shift's second round, or a re-check ("Re-check N" with its pass).
export const tryBadge = (run) => {
  if (run?.round === 2) return el('span', { class: 'tag' }, '2nd try');
  if (run?.round === 'recheck') return el('span', { class: 'tag' }, run.pass ? `Re-check ${run.pass}` : 'Re-check');
  return undefined;
};

export function verdictBadge(second) {
  if (!second) return el('span', { class: 'muted' }, 'Not asked');
  const word = VERDICT_WORDS[second.verdict] ?? second.verdict;
  if (second.verdict === 'BROKEN') return badge('x-circle', 'danger', word);
  if (second.verdict === 'HOLDS' && !second.modified) return badge('check-circle', 'success', word);
  return badge('alert-triangle', 'warning', word);
}

export function logBadge(log) {
  return log.ok ? badge('shield-check', 'success', 'Log verified') : badge('alert-triangle', 'danger', 'Log broken');
}

// The result of the hash chain check, in full.
export function logResult(log) {
  if (log.ok) return el('p', { class: 'callout' }, icon('shield-check', 'success'), `Hash chain intact: ${log.lines} entries verified.`);
  const where = log.line ? `Hash chain broken at entry ${log.line}` : 'The hash chain could not be verified';
  return el('p', { class: 'callout danger', role: 'alert' }, icon('alert-triangle', 'danger'), `${where}: ${log.error}. Do not trust this run's log; compare it with a copy or run the case again.`);
}

export const panel = (title, ...content) => el('section', { class: 'panel' }, title ? el('h2', {}, title) : undefined, content);

export const empty = (text) => el('p', { class: 'empty' }, text);

export const codeBlock = (text, label) => el('pre', { class: 'code', tabindex: 0, 'aria-label': label }, el('code', {}, text));

export const disclosure = (key, summary, ...content) => el('details', { 'data-open': key }, el('summary', { 'data-key': `summary-${key}` }, icon('chevron-right'), summary), content);

// columns: a heading, [heading, class] or a ready th element. rows: tr elements.
export function table(label, columns, rows) {
  const head = columns.map((c) => {
    if (c instanceof Node) return c;
    const [text, cls] = [c].flat();
    return el('th', { scope: 'col', class: cls }, text);
  });
  return el('div', { class: 'table-scroll' }, el('table', { 'aria-label': label }, el('thead', {}, el('tr', {}, head)), el('tbody', {}, rows)));
}

// A table row that opens a run: click it, or move to it with j and k and press Enter.
export function row(runId, key, ...cells) {
  if (!runId) return el('tr', {}, cells);
  const node = el('tr', { class: 'clickable', tabindex: 0, 'data-row': '', 'data-href': `#/run/${runId}`, 'data-key': `row-${key}` }, cells);
  node.addEventListener('click', (event) => {
    if (!event.target.closest('a, button')) location.hash = node.dataset.href;
  });
  return node;
}

export const td = (content, cls) => el('td', { class: cls }, content);

// Replace what a container shows and keep the focus, the caret and the open sections.
export function swap(container, ...nodes) {
  const active = container.contains(document.activeElement) ? document.activeElement : undefined;
  const key = active?.dataset.key;
  const caret = active?.selectionStart;
  const open = new Set([...container.querySelectorAll('details[open]')].map((d) => d.dataset.open));
  container.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  for (const d of container.querySelectorAll('details')) d.open = open.has(d.dataset.open);
  if (!key) return;
  const next = container.querySelector(`[data-key="${key}"]`);
  next?.focus({ preventScroll: true });
  if (typeof caret === 'number') next?.setSelectionRange(caret, caret);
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
  code: (b) => codeBlock(b.text, 'Code'),
  table: (b) =>
    table(
      'Table',
      b.head.map((c) => el('th', { scope: 'col' }, inline(c))),
      b.rows.map((cells) => el('tr', {}, cells.map((c) => el('td', {}, inline(c))))),
    ),
};

export const markdown = (blocks) => el('div', { class: 'prose' }, blocks.map((b) => RENDER[b.type](b)));
