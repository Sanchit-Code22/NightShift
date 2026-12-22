// Live view: a status line, one strip of 7 steps per case and the event ticker.
import { el, badge, resumedBadge, runLink, totals } from './dom.js';
import { describeEvent, formatMs, liveBoard, statusLine } from './model.js';

const TICKER_SIZE = 40;
const SYMBOLS = { pending: '○', running: '◔', done: '✓', warning: '!', failed: '✗', skipped: '–' };

const elapsed = (since) => formatMs(Math.max(0, Date.now() - Date.parse(since)));

function stepCell(step) {
  const time = step.status === 'running' ? el('span', { class: 'time', 'data-since': step.since }, elapsed(step.since)) : el('span', { class: 'time' }, formatMs(step.ms));
  const attempt = step.attempt > 1 ? ` ×${step.attempt}` : '';
  return el(
    'li',
    { class: `step ${step.status}` },
    el('span', { class: 'mark', 'aria-hidden': 'true' }, SYMBOLS[step.status]),
    el('span', { class: 'name' }, `${step.label}${attempt}`),
    el('span', { class: 'state' }, step.note ? `${step.status} · ${step.note}` : step.status),
    time,
  );
}

function caseStrip({ id, run }) {
  return el(
    'article',
    { class: `case-file strip ${run.outcome}` },
    el('header', {}, el('h3', { class: 'tag' }, id), badge(run.outcome, run.outcome), run.resumed ? resumedBadge() : undefined, runLink(run.runId)),
    el('ol', { class: 'steps' }, run.steps.map(stepCell)),
  );
}

function queueRow(ids) {
  if (ids.length === 0) return undefined;
  return el('section', { class: 'queue', 'aria-label': 'Queue' }, el('h3', {}, 'Queue'), el('ul', {}, ids.map((id) => el('li', { class: 'tag' }, id))));
}

function statusBanner(runs) {
  const running = runs.filter((r) => r.outcome === 'running');
  const lines = running.length > 0 ? running.map(statusLine) : ['No case is running right now.'];
  return el('div', { class: `status-line ${running.length > 0 ? 'running' : 'idle'}` }, lines.map((line) => el('p', {}, line)));
}

export function tickerItem({ runId, entry }) {
  return el(
    'li',
    { class: 'tick' },
    el('time', { datetime: entry.ts }, new Date(entry.ts).toLocaleTimeString()),
    runLink(runId, runId.slice(0, 8)),
    el('strong', {}, entry.event),
    el('span', {}, describeEvent(entry)),
  );
}

// The page is built once; updates only replace the strips and add ticker lines, so the
// screen reader hears new events and nothing else.
export function createLive(recent) {
  let drawn = '';
  const band = el('div', {});
  const status = el('div', { role: 'status' });
  const board = el('div', { class: 'board' });
  const ticker = el('ol', { class: 'ticker', role: 'log', 'aria-live': 'polite', 'aria-label': 'Event ticker', tabindex: 0 });
  ticker.append(...recent.map(tickerItem));
  const columns = el(
    'div',
    { class: 'live' },
    el('section', { 'aria-label': 'Cases' }, status, board),
    el('aside', { class: 'case-file' }, el('h2', {}, 'Event ticker'), ticker),
  );
  const root = el('div', {}, band, columns);
  return {
    root,
    update({ runs, cases, summary }) {
      // Unchanged data is left alone, so the keyboard focus and the animations stay.
      const signature = JSON.stringify({ runs, cases, summary });
      if (signature === drawn) return;
      drawn = signature;
      band.replaceChildren(totals(summary));
      status.replaceChildren(statusBanner(runs));
      const { strips, queue } = liveBoard(cases, runs);
      board.replaceChildren(...[...strips.map(caseStrip), queueRow(queue)].filter(Boolean));
    },
    push(message) {
      ticker.prepend(tickerItem(message));
      ticker.firstElementChild.classList.add('fresh');
      while (ticker.children.length > TICKER_SIZE) ticker.lastElementChild.remove();
    },
    tick() {
      for (const node of root.querySelectorAll('[data-since]')) node.textContent = elapsed(node.dataset.since);
    },
  };
}
