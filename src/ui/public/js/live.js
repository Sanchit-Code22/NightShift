// Live: what runs now, the night's timeline, the cases and the activity feed.
import { clock, el, empty, panel, row, runLink, statusBadge, swap, table, td, time } from './dom.js';
import { icon } from './icons.js';
import { caseCounts, caseRows, doingLine, elapsedMs, eventIcon, eventLine, formatMs, idleLine, laneTrace, liveAxis, MAX_ATTEMPTS, shortMs, stepKey, STEPS } from './model.js';
import { createSky } from './shiftsky.js';
import { shiftOver } from './sky.js';
import { waterfall } from './waterfall.js';

const FEED_SIZE = 50;
const STEP_ICONS = {
  pending: ['circle', 'neutral', 'Pending'],
  running: ['loader', 'running', 'Running'],
  done: ['check-circle', 'success', 'Done'],
  warning: ['alert-triangle', 'warning', 'Warning'],
  failed: ['x-circle', 'danger', 'Failed'],
  skipped: ['minus-circle', 'neutral', 'Skipped'],
};

const stepLabel = (name) => {
  const { key, attempt } = stepKey(name);
  const label = STEPS.find((s) => s.key === key)?.label;
  if (!label) return '–';
  return attempt > 1 ? `${label} ${attempt}` : label;
};

function stepper(run, now) {
  return el(
    'ol',
    { class: 'stepper' },
    run.steps.map((s) => {
      const [name, tone, word] = STEP_ICONS[s.status];
      const ms = s.status === 'running' && s.since ? now - Date.parse(s.since) : s.ms;
      return el(
        'li',
        { class: s.status, 'aria-current': s.status === 'running' ? 'step' : undefined },
        icon(name, tone),
        el('span', { class: 'step-name' }, s.label),
        el('span', { class: 'sr-only' }, word),
        el('span', { class: 'step-time mono' }, ms === undefined ? '–' : formatMs(ms)),
      );
    }),
  );
}

function runningPanel(run, now) {
  const elapsed = elapsedMs(run, now);
  return panel(
    'Now running',
    el('p', { class: 'run-title' }, runLink(run.runId, run.caseId, 'now-case'), el('span', { class: 'mono muted' }, run.runId)),
    stepper(run, now),
    el(
      'dl',
      { class: 'facts' },
      el('div', {}, el('dt', {}, 'Attempt'), el('dd', { class: 'mono' }, `${run.attempts || 1} of ${MAX_ATTEMPTS}`)),
      el('div', {}, el('dt', {}, 'Tirion calls'), el('dd', { class: 'mono' }, `${run.tirionRuns} of ${run.limits.tirionRuns}`)),
      el(
        'div',
        { class: 'elapsed' },
        el('dt', {}, 'Elapsed'),
        el('dd', {}, el('span', { class: 'mono' }, `${formatMs(elapsed)} of ${shortMs(run.limits.wallMs)}`), el('progress', { max: run.limits.wallMs, value: Math.min(elapsed, run.limits.wallMs), 'aria-label': 'Time used of the limit' })),
      ),
    ),
  );
}

const CASE_COLUMNS = ['Case', 'Status', 'Step', ['Attempts', 'num'], ['Tirion calls', 'num'], ['Duration', 'num'], ['Updated', 'num']];

function casesTable(rows, now) {
  return table(
    'Cases',
    CASE_COLUMNS,
    rows.map(({ id, run }) =>
      row(
        run?.runId,
        id,
        td(run ? runLink(run.runId, id) : id, 'mono'),
        td(statusBadge(run?.outcome ?? 'queued')),
        td(run ? stepLabel(run.step) : '–'),
        td(run?.attempts ?? '–', 'num'),
        td(run?.tirionRuns ?? '–', 'num'),
        td(run ? formatMs(elapsedMs(run, now)) : '–', 'num'),
        td(time(run?.updatedAt), 'num'),
      ),
    ),
  );
}

function feedItem({ runId, caseId, entry }) {
  const [name, tone] = eventIcon(entry);
  return el(
    'li',
    {},
    icon(name, tone),
    el('time', { datetime: entry.ts, class: 'mono muted' }, clock(entry.ts, true)),
    el('a', { class: 'mono', href: `#/run/${runId}` }, caseId),
    el('span', {}, eventLine(entry)),
  );
}

// The page is built once. The feed only gains new items, so a screen reader hears
// new events and nothing else.
export function createLive() {
  let data;
  let drawn = '';
  let chart;
  const logged = new Set();
  const status = el('p', { class: 'sky-title' });
  const counts = el('ul', { class: 'counts' });
  const sky = createSky({ height: 120, headline: status, below: counts });
  const current = el('div', {});
  const trace = el('div', {});
  const cases = el('div', {});
  const feed = el('ol', { class: 'feed', role: 'log', 'aria-live': 'polite', 'aria-label': 'Activity', tabindex: 0 });
  const feedEmpty = empty('Nothing has happened yet. Events appear here as the crew works.');
  const root = el(
    'div',
    { class: 'page' },
    el('h1', { class: 'sr-only' }, 'Live'),
    sky.root,
    current,
    panel('Timeline', trace),
    el('div', { class: 'columns' }, panel('Cases', cases), panel('Activity', feedEmpty, feed)),
  );

  const running = () => data.details.map((d) => d.run).filter((r) => r.outcome === 'running');

  function drawTimeline(now) {
    if (data.details.length === 0) {
      chart = undefined;
      swap(trace, empty('No runs yet. Start the crew with npm run nightly.'));
      return;
    }
    const events = data.details.flatMap((d) => d.events);
    // An idle night ends at its last event, not at the time it is looked at.
    const end = running().length > 0 ? now : Math.max(...events.map((e) => Date.parse(e.ts)));
    const lanes = caseRows(data.cases, data.details.map((d) => d.run)).map(({ id, run }) => {
      const detail = data.details.find((d) => d.run.runId === run?.runId);
      const lane = detail ? laneTrace(detail.events, run.outcome, now) : { segments: [], resumes: [] };
      return { id, label: id, href: run ? `#/run/${run.runId}` : undefined, ...lane };
    });
    chart = waterfall(liveAxis(events, end), lanes);
    swap(trace, chart.root);
  }

  // The sky and the sentence over it.
  function drawSky(now) {
    sky.draw(data.details, now);
    const active = running();
    const queued = caseCounts(caseRows(data.cases, data.details.map((d) => d.run))).queued;
    const over = shiftOver(data.details.map((d) => d.events), now);
    const text = active.length > 0 ? active.map(doingLine).join(' · ') : idleLine(queued, over);
    if (status.textContent !== text) status.textContent = text;
  }

  // The parts that change as time passes.
  function drawClock() {
    const now = Date.now();
    const rows = caseRows(data.cases, data.details.map((d) => d.run));
    const n = caseCounts(rows);
    const active = running();
    swap(
      counts,
      [
        ['success', 'Solved', n.solved],
        ['danger', 'Unsolved', n.unsolved],
        ['neutral', 'Stopped', n.stopped],
        ['neutral hollow', 'Queued', n.queued],
      ]
        .filter(([, label, value]) => label !== 'Stopped' || value > 0)
        .map(([tone, label, value]) => el('li', {}, el('span', { class: `dot ${tone}` }), `${label} `, el('span', { class: 'mono' }, value))),
    );
    swap(current, active.length > 0 ? active.map((r) => runningPanel(r, now)) : [empty('No case is running. Start the crew with npm run nightly.')]);
    swap(cases, rows.length > 0 ? casesTable(rows, now) : empty('No cases found. Add one with npm run build-cases.'));
  }

  function writeFeed() {
    const entries = data.details.flatMap(({ run, events }) => events.map((entry) => ({ runId: run.runId, caseId: run.caseId, entry })));
    entries.sort((a, b) => a.entry.ts.localeCompare(b.entry.ts) || a.entry.seq - b.entry.seq);
    for (const item of entries.slice(-FEED_SIZE)) {
      const id = `${item.runId}:${item.entry.seq}`;
      if (logged.has(id)) continue;
      logged.add(id);
      feed.prepend(feedItem(item));
    }
    while (feed.children.length > FEED_SIZE) feed.lastElementChild.remove();
    feedEmpty.hidden = feed.children.length > 0;
  }

  return {
    root,
    update(next) {
      const signature = JSON.stringify(next);
      if (signature === drawn) return;
      drawn = signature;
      data = next;
      drawSky(Date.now());
      drawClock();
      drawTimeline(Date.now());
      writeFeed();
    },
    tick() {
      if (!data) return;
      drawSky(Date.now());
      if (running().length === 0) return;
      drawClock();
      if (chart && !chart.advance(Date.now())) drawTimeline(Date.now());
    },
  };
}
