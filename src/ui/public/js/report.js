// Morning report: the night in one sentence, its numbers, a table and what went wrong. Also the list of all runs.
import { performance } from './crew-page.js';
import { badge, el, empty, logBadge, panel, row, runLink, shiftTime, statusBadge, swap, table, td, time, tryBadge, verdictBadge } from './dom.js';
import { reportHtml } from './export.js';
import { filterGroup, formatMs, morningLine, reportStats, shiftDay, sortDetails, STATUS_WORDS, summaryText, timeOfDeathLabel, VERDICT_WORDS } from './model.js';
import { gradeSummary, gradeWords, holdUp, killLog, latestShift, needsYou, nightFacts, nightSentence, tonightRuns, wentWrong } from './night.js';
import { createSky } from './shiftsky.js';
import { hhmm, shiftWindow } from './sky.js';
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
    td(formatMs(run.activeMs) || '–', 'num'),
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

function saveFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/html' }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const EXPORT_COLUMNS = ['Case', 'Status', 'Confidence', 'Time of death', 'Second opinion', 'Attempts', 'Duration', "Real developers' tests"];
const EXPORT_NUMERIC = [2, 5, 6];

const gradeText = (grade) => ({ true: 'Pass', false: 'Fail' })[grade?.hiddenTestsPassed] ?? 'Not graded yet';

const exportRow = ({ run, state }) => [
  run.caseId,
  [STATUS_WORDS[run.outcome] ?? run.outcome, run.outcome],
  run.confidence ?? '–',
  state?.timeOfDeath ? timeOfDeathLabel(state.timeOfDeath) : '–',
  state?.secondOpinion ? (VERDICT_WORDS[state.secondOpinion.verdict] ?? state.secondOpinion.verdict) : 'Not asked',
  run.attempts,
  formatMs(run.activeMs),
  gradeText(run.grade),
];

function exportButton(report, details) {
  const button = el('button', { type: 'button', class: 'button', 'data-key': 'export', disabled: details.length === 0 ? '' : undefined }, 'Export');
  button.addEventListener('click', () => {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    saveFile(`morning-report-${day}.html`, reportHtml({ ...report, title: 'Night Shift morning report', columns: EXPORT_COLUMNS, numeric: EXPORT_NUMERIC, rows: details.map(exportRow), made: `${day} ${hhmm(now)}` }));
  });
  return button;
}

const wrongItem = ({ text, runs }) => el('li', {}, `${text}: `, runs.map((r, i) => [i > 0 ? ', ' : '', runLink(r.runId, r.caseId)]));

function wrongPanel(sections) {
  if (sections.length === 0) return panel('What went wrong', empty('Nothing: every case that ran was solved and checked, without a crash.'));
  return panel('What went wrong', sections.map((s) => el('div', {}, el('h3', {}, s.title), el('ul', { class: 'proof' }, s.items.map(wrongItem)))));
}

// "22:42–06:10" of the logged shift, or the day of the latest run when no shift was logged.
function shiftLine(shift, runs) {
  if (shift) return `Shift of ${shiftTime(shift.startedAt)} to ${shiftTime(shift.endedAt)}`;
  const latest = runs.map((r) => r.startedAt).filter(Boolean).sort((a, b) => a.localeCompare(b)).at(-1);
  return latest ? `Runs up to ${shiftDay(latest)}. No shift is in the logs yet.` : 'No shift is in the logs yet.';
}

let drawSky;

// Moves the report's sky on with the clock.
export const tickReport = () => drawSky?.(Date.now());

export function renderReport(container, { details, runs, shifts, drills }) {
  const stats = reportStats(details);
  const logged = latestShift(shifts);
  const tonight = tonightRuns(runs, drills, logged);
  const shift = shiftLine(logged, runs);
  const facts = nightFacts(tonight, [...shifts, ...drills]);
  const sentence = nightSentence(stats, facts);
  const wrong = wentWrong(details, runs);
  const numbers = [
    ['Solved', stats.solved],
    ['Unsolved', stats.unsolved],
    ['Stopped', stats.stopped],
    ['Avg confidence', stats.average ?? '–'],
    ['Crashes resumed', facts.crashes > 0 ? `${facts.resumed} of ${facts.crashes}` : 'No crashes'],
    ["Matches the real developers' fix", gradeWords(gradeSummary(details.map((d) => d.run)))],
  ];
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
    sky.draw(details, now, drills, logged, runs);
    const { end } = shiftWindow(details.map((d) => d.events), now, false, logged);
    const text = morningLine(stats, now >= end && stats.running === 0, hhmm(end));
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
      el('div', { class: 'actions end' }, copyButton(summaryText(`Night Shift morning report. ${shift}`, sentence, details), details.length === 0), exportButton({ shift, sentence, numbers, wrong, needs: needsYou(details), nightKills: killLog(tonight), holds: holdUp(tonight) }, details), print),
      el('p', { class: 'summary' }, sentence),
      el('dl', { class: 'metrics' }, numbers.map(([label, value]) => metric(label, value))),
      el('div', { class: 'filter-bar' }, tabs, search),
      results,
      details.length > 0 ? wrongPanel(wrong) : undefined,
      details.length > 0 ? performance(crewStats(details)) : undefined,
    ),
  );
}

const RUN_FILTERS = [
  ['all', 'All', () => true],
  ['crashed', 'Crashed + resumed', (r) => r.crashes.length > 0],
];
let runFilter = 'all';

const crashTag = (run) => (run.crashes.length > 0 ? el('span', { class: 'tag warning', title: 'The crew was killed in this run and took it up again' }, 'Crashed + resumed') : undefined);

const runRow = (r) =>
  row(
    r.runId,
    r.runId,
    td([runLink(r.runId), tryBadge(r), crashTag(r)], 'mono'),
    td(statusBadge(r.outcome)),
    td(r.confidence ?? '–', 'num'),
    td(r.attempts ?? '–', 'num'),
    td(r.startedAt ? shiftDay(r.startedAt) : '–'),
    td(time(r.startedAt), 'num'),
    td(formatMs(r.activeMs) || '–', 'num'),
    td(logBadge(r.log)),
  );

const RUN_COLUMNS = ['Run', 'Status', ['Confidence', 'num'], ['Attempts', 'num'], 'Shift', ['Started', 'num'], ['Duration', 'num'], 'Log'];

export function renderRuns(container, runs) {
  const list = el('div', {});
  const tabs = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Filter runs' });

  function drawRuns() {
    swap(
      tabs,
      RUN_FILTERS.map(([name, label, test]) => {
        const button = el('button', { type: 'button', 'aria-pressed': String(runFilter === name), 'data-key': `runs-${name}` }, label, el('span', { class: 'count mono' }, runs.filter(test).length));
        button.addEventListener('click', () => {
          runFilter = name;
          drawRuns();
        });
        return button;
      }),
    );
    const shown = runs.filter(RUN_FILTERS.find(([name]) => name === runFilter)[2]);
    swap(list, shown.length > 0 ? table('Runs', RUN_COLUMNS, shown.map(runRow)) : empty(runs.length > 0 ? 'No run has crashed. Choose All to see every run.' : 'No runs yet. Start the crew with npm run nightly.'));
  }

  drawRuns();
  swap(
    container,
    el('div', { class: 'page' }, el('header', { class: 'page-head' }, el('div', {}, el('h1', {}, 'Runs'), el('p', { class: 'subtitle' }, 'Every run of every case')), tabs), list),
  );
}
