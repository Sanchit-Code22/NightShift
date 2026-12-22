// The app shell: routing, data loading, the live event stream, theme and keyboard.
import { renderCrew } from './crew-page.js';
import { renderDetail } from './detail.js';
import { el, swap } from './dom.js';
import { icon } from './icons.js';
import { renderJudges } from './judges.js';
import { createLive } from './live.js';
import { parseRoute, representativeRun, RUN_ID } from './model.js';
import { latestShift } from './night.js';
import { renderReport, renderRuns, tickReport } from './report.js';
import { hhmm } from './sky.js';

const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const PAGES = { live: 'Live', report: 'Morning report', runs: 'Runs', crew: 'Crew', judges: 'For judges', notfound: 'Not found', case: 'Case' };
let live;
let shown = '';
let generation = 0;
let pending;

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

function runUrl(runId, suffix = '') {
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) throw new Error('Not a run id');
  return `/api/runs/${encodeURIComponent(runId)}${suffix}`;
}

const getRun = (runId) => getJson(runUrl(runId));

// A run's detail is fetched again only when its summary changed.
const cache = new Map();

async function detailOf(run) {
  const key = JSON.stringify(run);
  const known = cache.get(run.runId);
  if (known?.key === key && run.log.ok) return known.detail;
  const detail = await getRun(run.runId);
  cache.set(run.runId, { key, detail });
  return detail;
}

// The run that stands for each case, with its events.
function detailsOf(runs) {
  const caseIds = [...new Set(runs.map((r) => r.caseId))].sort((a, b) => a.localeCompare(b));
  return Promise.all(caseIds.map((id) => detailOf(representativeRun(runs.filter((r) => r.caseId === id)))));
}

// The sidebar's crew status, on every page.
function crewStatus(runs) {
  const running = runs.filter((r) => r.outcome === 'running');
  const intact = runs.filter((r) => r.log.ok).length;
  const state = running.length > 0 ? `Running ${running.map((r) => r.caseId).join(', ')}` : 'Idle';
  const whole = intact === runs.length;
  swap($('#crew'), el('p', { title: state }, el('span', { class: `dot ${running.length > 0 ? 'running pulse' : 'neutral'}` }), state));
  swap(
    $('#integrity'),
    el('p', { class: whole ? '' : 'tone-danger', title: `Log integrity: ${intact}/${runs.length}` }, icon('shield-check', whole ? 'success' : 'danger'), 'Log integrity: ', el('span', { class: 'mono' }, `${intact}/${runs.length}`)),
  );
}

// The top bar's shift times, from the shift log.
function shiftHours(shifts) {
  const shift = latestShift(shifts);
  $('#shift-hours').textContent = shift ? `${hhmm(shift.startedAt)}–${hhmm(shift.until)}` : 'none logged yet';
}

function breadcrumb(route) {
  const run = route.name === 'run';
  const caseId = run ? route.runId.slice(0, 'case-000'.length) : undefined;
  const trail = run ? [['Morning report', '#/report'], [caseId, `#/run/${route.runId}`], [route.runId]] : [['Night Shift', '#/live'], [PAGES[route.name]]];
  document.title = `${caseId ?? PAGES[route.name]} · Night Shift`;
  swap(
    $('#breadcrumb'),
    trail.map(([text, href], i) =>
      el(
        'li',
        {},
        i > 0 ? icon('chevron-right') : undefined,
        i === trail.length - 1 ? el('span', { 'aria-current': 'page', class: run ? 'mono' : undefined }, text) : el('a', { href }, text),
      ),
    ),
  );
}

// Redraw only when the data changed, so the reader's place stays.
function draw(data, render) {
  const signature = JSON.stringify(data);
  if (signature === shown) return;
  shown = signature;
  render();
}

async function showPage(route, isCurrent) {
  if (route.name === 'notfound' || route.name === 'case') {
    view.replaceChildren(el('div', { class: 'callout danger', role: 'alert' }, icon('alert-triangle', 'danger'), 'Not found. Check the address, or open the Runs page.'));
    return;
  }
  const [runs, cases, { shifts, drills }] = await Promise.all([getJson('/api/runs'), getJson('/api/cases'), getJson('/api/shifts')]);
  if (!isCurrent()) return;
  crewStatus(runs);
  shiftHours(shifts);
  if (route.name === 'runs') {
    draw(runs, () => renderRuns(view, runs));
    return;
  }
  if (route.name === 'run') {
    // Ask only for an id the server itself listed, never for the text in the address bar.
    const known = runs.find((r) => r.runId === route.runId);
    if (!known) throw new Error(`there is no run ${route.runId}`);
    const [detail, transcripts] = await Promise.all([getRun(known.runId), getJson(runUrl(known.runId, '/tirion'))]);
    const data = { ...detail, transcripts };
    if (isCurrent()) draw(data, () => renderDetail(view, data, route.tab));
    return;
  }
  if (route.name === 'crew') {
    const stats = await getJson('/api/crew');
    if (isCurrent()) draw(stats, () => renderCrew(view, stats));
    return;
  }
  const details = await detailsOf(runs);
  if (!isCurrent()) return;
  if (route.name === 'judges') {
    const verified = await getJson('/api/verify');
    if (isCurrent()) draw({ details, verified }, () => renderJudges(view, { details, runs, verified }));
    return;
  }
  if (route.name === 'report') {
    draw({ details, runs, shifts, drills }, () => renderReport(view, { details, runs, shifts, drills }));
    return;
  }
  if (!live) {
    live = createLive();
    view.replaceChildren(live.root);
  }
  live.update({ cases, details, runs, shifts, drills });
}

function failure(route, error) {
  const fix = route.name === 'run' ? 'Check that the run id exists on the Runs page.' : 'Check that the console is still running (npm run console), then reload.';
  return el('div', { class: 'callout danger', role: 'alert' }, icon('alert-triangle', 'danger'), `Could not load this page: ${error.message}. ${fix}`);
}

function showError(error) {
  live = undefined;
  shown = '';
  view.replaceChildren(failure(parseRoute(location.hash), error));
}

async function refresh() {
  const route = parseRoute(location.hash);
  const mine = ++generation;
  try {
    await showPage(route, () => mine === generation);
  } catch (error) {
    if (mine !== generation) return;
    live = undefined;
    shown = '';
    view.replaceChildren(failure(route, error));
  }
}

// Many events can arrive at once: load the data again at most a few times a second.
function refreshSoon() {
  pending ??= setTimeout(() => {
    pending = undefined;
    refresh().catch(showError);
  }, 300);
}

const skeleton = () => el('div', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': 'Loading' }, Array.from({ length: 6 }, () => el('div', {})));

function navigate() {
  const route = parseRoute(location.hash);
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === route.name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  breadcrumb(route);
  shown = '';
  live = undefined;
  view.replaceChildren(skeleton());
  refresh().catch(showError);
}

function connection(text, tone) {
  swap($('#connection'), el('span', { class: `dot ${tone}` }), text);
}

function listen() {
  const source = new EventSource('/api/stream');
  source.addEventListener('open', () => {
    connection('Live', 'success');
    refreshSoon(); // catch up on anything missed while disconnected
  });
  source.addEventListener('error', () => connection('Reconnecting', 'warning'));
  source.addEventListener('message', refreshSoon);
}

const systemLight = globalThis.matchMedia('(prefers-color-scheme: light)');
const theme = () => document.documentElement.dataset.theme ?? (systemLight.matches ? 'light' : 'dark');

function themeButton() {
  const next = theme() === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Light theme' : 'Dark theme';
  $('#theme').setAttribute('aria-label', `Switch to ${label.toLowerCase()}`);
  swap($('#theme'), icon(next === 'light' ? 'sun' : 'moon'), el('span', { class: 'nav-text' }, label));
}

$('#theme').addEventListener('click', () => {
  const next = theme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
  themeButton();
});
systemLight.addEventListener('change', themeButton);

// j and k move through the rows of the page's table.
function moveRow(step) {
  const rows = [...view.querySelectorAll('[data-row]')];
  if (rows.length === 0) return;
  const at = rows.indexOf(document.activeElement);
  rows[at < 0 ? 0 : Math.min(Math.max(at + step, 0), rows.length - 1)].focus();
}

const JUMPS = { l: '#/live', r: '#/report', j: '#/judges' };
let prefix = 0;

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select')) return;
  const after = Date.now() - prefix < 1000;
  prefix = 0;
  if (after && Object.hasOwn(JUMPS, event.key)) location.hash = JUMPS[event.key];
  else if (event.key === 'g') prefix = Date.now();
  else if (event.key === 'j' || event.key === 'k') moveRow(event.key === 'j' ? 1 : -1);
  else if (event.key === 'Enter' && event.target.matches('[data-row]')) location.hash = event.target.dataset.href;
  else if (event.key === '?') $('#shortcuts').togglePopover();
});

for (const [selector, name] of [['[data-nav="live"]', 'play'], ['[data-nav="report"]', 'file-text'], ['[data-nav="runs"]', 'list'], ['[data-nav="crew"]', 'users'], ['[data-nav="judges"]', 'shield-check']]) $(selector).prepend(icon(name));
// The skip link moves the focus without changing the screen in the address bar.
$('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  view.focus();
});
globalThis.addEventListener('hashchange', navigate);
setInterval(() => {
  live?.tick();
  tickReport();
}, 1000);
// A crashed run sends no more events; look again now and then so it stops showing as running.
setInterval(refreshSoon, 60_000);
themeButton();
connection('Connecting', 'neutral');
listen();
navigate();
