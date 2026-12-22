// Morning report: the night in one paragraph, four numbers and a table. Also the list of all runs.
import { performance } from './crew-page.js';
import { badge, el, empty, logBadge, row, runLink, statusBadge, swap, table, td, time, tryBadge, verdictBadge } from './dom.js';
import { filterGroup, formatMs, morningLine, reportStats, shiftDay, sortDetails, summarySentence, summaryText, timeOfDeathLabel } from './model.js';
import { createSky } from './shiftsky.js';
import { shiftWindow } from './sky.js';
import { crewStats } from './team.js';

const FILTERS = [
  ['all', 'All'],
  ['solved', 'Solved'],
  ['unsolved', 'Unsolved'],
  ['stopped', 'Stopped'],
];

// What the reader chose; it outlives redraws and page changes.
const view = { filter: 'all', search: '', sort: {} };

// A 60px bar of the five parts of the score.
function scoreBar(confidence) {
  if (!confidence) return undefined;
  const title = confidence.parts.map((p) => `${p.name}: ${p.points}/${p.max}`).join('\n');
  return el(
    'span',
    { class: 'segments', title, 'aria-hidden': 'true' },
    confidence.parts.map((p) => el('progress', { class: `w${p.max}`, max: p.max, value: p.points })),
  );
}

function resultsRow({ run, state, confidence }) {
  const found = state?.timeOfDeath?.commit;
  return row(
    run.runId,
    run.caseId,
    td([runLink(run.runId, run.caseId), tryBadge(run)], 'mono'),
    td(statusBadge(run.outcome)),
    td(el('span', { class: 'score' }, el('span', { class: 'mono' }, run.confidence ?? '–'), scoreBar(confidence)), 'num'),
    td(state?.timeOfDeath ? el('span', { class: found ? 'mono' : 'tone-warning' }, timeOfDeathLabel(state.timeOfDeath)) : el('span', { class: 'muted' }, '–')),
    td(verdictBadge(state?.secondOpinion)),
    td(run.attempts ?? state?.attempts?.length ?? '–', 'num'),
    td(formatMs(run.activeMs), 'num'),
    td(run.log.ok ? badge('shield-check', 'success', el('span', { class: 'sr-only' }, 'Chain intact')) : badge('shield-check', 'danger', 'Broken')),
  );
}

function sortHeader(key, label, redraw) {
  const direction = view.sort.key === key ? view.sort.direction : undefined;
  const button = el('button', { type: 'button', class: 'sort', 'data-key': `sort-${key}` }, label, el('span', { class: `caret ${direction ?? ''}`, 'aria-hidden': 'true' }));
  button.addEventListener('click', () => {
    view.sort = { key, direction: direction === 'descending' ? 'ascending' : 'descending' };
    redraw();
  });
  return el('th', { scope: 'col', class: 'num', 'aria-sort': direction ?? 'none' }, button);
}

function copyButton(text, disabled) {
  const said = el('span', { class: 'muted', role: 'status' });
  const button = el('button', { type: 'button', class: 'button primary', 'data-key': 'copy', disabled: disabled ? '' : undefined }, 'Copy summary');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      said.textContent = 'Copied';
    } catch {
      said.textContent = 'Could not copy. Allow clipboard access for this page, or use Print.';
    }
  });
  return [said, button];
}

let drawSky;

// Moves the report's sky on with the clock.
export const tickReport = () => drawSky?.(Date.now());

export function renderReport(container, { summary, details, runs, drills }) {
  const stats = reportStats(details, summary.totalMs);
  const latest = runs.map((r) => r.startedAt).filter(Boolean).sort((a, b) => a.localeCompare(b)).at(-1);
  const shift = `Shift of ${shiftDay(latest ?? Date.now())}, 22:00–06:00`;
  const results = el('div', {});
  const tabs = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Filter by status' });
  const search = el('input', { type: 'search', class: 'search', placeholder: 'Filter by case id', 'aria-label': 'Filter by case id', 'data-key': 'search' });
  search.value = view.search;

  function drawTabs() {
    swap(
      tabs,
      FILTERS.map(([name, label]) => {
        const count = name === 'all' ? details.length : details.filter((d) => filterGroup(d.run.outcome) === name).length;
        const button = el('button', { type: 'button', 'aria-pressed': String(view.filter === name), 'data-key': `filter-${name}` }, label, el('span', { class: 'count mono' }, count));
        button.addEventListener('click', () => {
          view.filter = name;
          drawTabs();
          drawResults();
        });
        return button;
      }),
    );
  }

  function drawResults() {
    const wanted = view.search.trim().toLowerCase();
    const shown = details.filter((d) => (view.filter === 'all' || filterGroup(d.run.outcome) === view.filter) && d.run.caseId.includes(wanted));
    if (details.length === 0) return swap(results, empty('No results yet. Start the crew with npm run nightly; each case appears here once it has run.'));
    if (shown.length === 0) return swap(results, empty('No case matches. Choose All or clear the search.'));
    const columns = ['Case', 'Status', sortHeader('confidence', 'Confidence', drawResults), 'Time of death', 'Second opinion', ['Attempts', 'num'], sortHeader('duration', 'Duration', drawResults), 'Log'];
    return swap(results, table('Results', columns, sortDetails(shown, view.sort).map(resultsRow)));
  }

  search.addEventListener('input', () => {
    view.search = search.value;
    drawResults();
  });
  const print = el('button', { type: 'button', class: 'button', 'data-key': 'print' }, 'Print');
  print.addEventListener('click', () => globalThis.print());
  const metric = (label, value) => el('div', {}, el('dd', { class: 'mono' }, value), el('dt', {}, label));
  const headline = el('p', { class: 'sky-title' });
  const sky = createSky({ height: 160, headline, below: el('p', { class: 'sky-sub' }, shift) });
  drawSky = (now) => {
    sky.draw(details, now, drills);
    const { end } = shiftWindow(details.map((d) => d.events), now);
    const text = morningLine(stats, now >= end && stats.running === 0);
    if (headline.textContent !== text) headline.textContent = text;
  };
  drawSky(Date.now());
  drawTabs();
  drawResults();
  swap(
    container,
    el(
      'div',
      { class: 'page' },
      el('h1', { class: 'sr-only' }, 'Morning report'),
      sky.root,
      el('div', { class: 'actions end' }, copyButton(summaryText(`Night Shift morning report. ${shift}`, stats, details), details.length === 0), print),
      el('p', { class: 'summary' }, summarySentence(stats)),
      details.length > 0 ? performance(crewStats(details)) : undefined,
      el('dl', { class: 'metrics' }, metric('Solved', stats.solved), metric('Unsolved', stats.unsolved), metric('Stopped', stats.stopped), metric('Avg confidence', stats.average ?? '–')),
      el('div', { class: 'filter-bar' }, tabs, search),
      results,
    ),
  );
}

export function renderRuns(container, runs) {
  const rows = runs.map((r) =>
    row(
      r.runId,
      r.runId,
      td([runLink(r.runId), tryBadge(r)], 'mono'),
      td(statusBadge(r.outcome)),
      td(r.confidence ?? '–', 'num'),
      td(r.startedAt ? shiftDay(r.startedAt) : '–'),
      td(time(r.startedAt), 'num'),
      td(formatMs(r.activeMs), 'num'),
      td(logBadge(r.log)),
    ),
  );
  swap(
    container,
    el(
      'div',
      { class: 'page' },
      el('header', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Runs'), el('p', { class: 'subtitle' }, 'Every run of every case'))),
      runs.length > 0
        ? table('Runs', ['Run', 'Status', ['Confidence', 'num'], 'Shift', ['Started', 'num'], ['Duration', 'num'], 'Log'], rows)
        : empty('No runs yet. Start the crew with npm run nightly.'),
    ),
  );
}
