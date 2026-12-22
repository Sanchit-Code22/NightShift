// Routing (#/live, #/report, #/run/<id>), data loading and the live event stream.
import { el } from './dom.js';
import { renderDetail } from './detail.js';
import { createLive } from './live.js';
import { representativeRun } from './model.js';
import { renderReport } from './report.js';

const view = document.querySelector('#view');
const connection = document.querySelector('#connection');
const RUN_ROUTE = /^#\/run\/(case-\d{3}-\d{14})$/;
const TICKER_SEED = 15;

let live;
let filter = 'all';
let shown = '';
let generation = 0;
let pending;

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

const getRun = (runId) => getJson(`/api/runs/${encodeURIComponent(runId)}`);

function currentRoute() {
  const run = RUN_ROUTE.exec(location.hash);
  if (run) return { name: 'run', runId: run[1] };
  return { name: location.hash === '#/report' ? 'report' : 'live' };
}

async function recentEvents(runs) {
  const newest = [...runs].sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))[0];
  if (!newest) return [];
  const { events } = await getRun(newest.runId);
  return events.slice(-TICKER_SEED).reverse().map((entry) => ({ runId: newest.runId, entry }));
}

async function showLive(isCurrent) {
  const [runs, cases] = await Promise.all([getJson('/api/runs'), getJson('/api/cases')]);
  const recent = live ? [] : await recentEvents(runs);
  if (!isCurrent()) return;
  if (!live) {
    live = createLive(recent);
    view.replaceChildren(live.root);
  }
  live.update({ runs, cases });
}

async function loadReport() {
  const [runs, summary] = await Promise.all([getJson('/api/runs'), getJson('/api/summary')]);
  const caseIds = [...new Set(runs.map((r) => r.caseId))].sort((a, b) => a.localeCompare(b));
  const details = await Promise.all(caseIds.map((id) => getRun(representativeRun(runs.filter((r) => r.caseId === id)).runId)));
  return { runs, summary, details };
}

// Redraw only when the data changed, so open sections and the scroll position stay.
function draw(key, data, build) {
  const signature = `${key}:${JSON.stringify(data)}`;
  if (signature === shown) return;
  shown = signature;
  const open = [...view.querySelectorAll('details')].map((d) => d.open);
  view.replaceChildren(build());
  view.querySelectorAll('details').forEach((d, i) => {
    d.open = open[i] ?? false;
  });
}

function setFilter(name) {
  filter = name;
  refresh().then(() => view.querySelector(`[data-filter="${name}"]`)?.focus());
}

async function showPage(route, isCurrent) {
  if (route.name === 'live') return showLive(isCurrent);
  if (route.name === 'report') {
    const data = await loadReport();
    if (isCurrent()) draw(`report-${filter}`, data, () => renderReport(data, filter, setFilter));
    return;
  }
  const data = await getRun(route.runId);
  if (isCurrent()) draw(route.runId, data, () => renderDetail(data));
}

async function refresh() {
  const route = currentRoute();
  const mine = ++generation;
  if (route.name !== 'live') live = undefined;
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === route.name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  try {
    await showPage(route, () => mine === generation);
  } catch (error) {
    if (mine !== generation) return;
    live = undefined;
    shown = '';
    view.replaceChildren(el('p', { class: 'notice', role: 'alert' }, `Could not load: ${error.message}`));
  }
}

// Many events can arrive at once: load the data again at most a few times a second.
function refreshSoon() {
  pending ??= setTimeout(() => {
    pending = undefined;
    refresh();
  }, 300);
}

function listen() {
  const source = new EventSource('/api/stream');
  source.addEventListener('open', () => {
    connection.textContent = '● live';
    refreshSoon(); // catch up on anything missed while disconnected
  });
  source.addEventListener('error', () => {
    connection.textContent = '○ reconnecting';
  });
  source.addEventListener('message', (message) => {
    live?.push(JSON.parse(message.data));
    refreshSoon();
  });
}

globalThis.addEventListener('hashchange', () => {
  shown = '';
  live = undefined;
  view.replaceChildren();
  refresh();
});
// The skip link moves the focus without changing the screen in the address bar.
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  view.focus();
});
setInterval(() => live?.tick(), 1000);
// A crashed run sends no more events; look again now and then so it stops showing as running.
setInterval(refreshSoon, 60_000);
listen();
await refresh();
