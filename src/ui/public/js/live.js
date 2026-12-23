// Live: the crew on shift, what runs now, the night's timeline, the cases and the activity feed.
import { avatar, who } from './avatar.js';
import { WORKERS } from './crew.js';
import { clock, el, empty, panel, row, runLink, statusBadge, swap, table, td, time, tryBadge } from './dom.js';
import { icon } from './icons.js';
import { caseCounts, caseRows, doingLine, elapsedMs, eventIcon, formatMs, idleLine, laneTrace, liveAxis, MAX_ATTEMPTS, shortMs, stepKey, STEPS } from './model.js';
import { latestShift } from './night.js';
import { createSky } from './shiftsky.js';
import { hhmm, shiftOver, shiftWindow } from './sky.js';
import { chain, rosterStatus, teamLine } from './team.js';
import { waterfall } from './waterfall.js';

const FEED_SIZE = 50;
const STEP_WORDS = { pending: 'Pending', running: 'Running', done: 'Done', warning: 'Warning', failed: 'Failed', skipped: 'Skipped' };

const stepLabel = (name) => {
  const { key, attempt } = stepKey(name);
  const label = STEPS.find((s) => s.key === key)?.label;
  if (!label) return '–';
  return attempt > 1 ? `${label} ${attempt}` : label;
};

// The members left to right; the one at work says what it is doing.
function handoffChain(detail) {
  const links = chain(detail);
  const active = links.find((l) => l.action);
  return [
    el(
      'ol',
      { class: 'chain' },
      links.map(({ member, status, result }) =>
        el(
          'li',
          { class: status, 'aria-current': status === 'running' ? 'step' : undefined },
          avatar(member),
          el('span', { class: 'chain-name' }, member.name),
          el('span', { class: 'sr-only' }, STEP_WORDS[status]),
          result ? el('span', { class: 'chain-result' }, result) : undefined,
        ),
      ),
    ),
    el('p', { class: 'chain-action' }, el('span', { class: 'dot running pulse' }), active?.action ?? 'Coordinator is handing over the work'),
  ];
}

function runningPanel(detail, now) {
  const { run } = detail;
  const elapsed = elapsedMs(run, now);
  return panel(
    'Now running',
    el('p', { class: 'run-title' }, runLink(run.runId, run.caseId, 'now-case'), el('span', { class: 'mono muted' }, run.runId)),
    handoffChain(detail),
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
        td(run ? [runLink(run.runId, id), tryBadge(run)] : id, 'mono'),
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

function feedItem({ runId, caseId, entry, reopened }) {
  const [, tone] = eventIcon(entry);
  const line = teamLine(entry, caseId, reopened);
  return el(
    'li',
    {},
    avatar(line.member, 16),
    el('span', { class: tone === 'danger' ? 'tone-danger' : undefined }, el('strong', {}, line.name), ` ${line.text}`),
    caseId ? el('a', { class: 'mono', href: `#/run/${runId}` }, caseId) : el('span', { class: 'mono muted' }, 'shift'),
    el('time', { datetime: entry.ts, class: 'mono muted' }, clock(entry.ts, true)),
  );
}

function rosterItem({ member, working, text }) {
  return el('li', { class: working ? 'working' : undefined }, who(member), el('p', { class: 'roster-status' }, el('span', { class: `dot ${working ? 'running pulse' : 'neutral'}` }), text));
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
  const roster = el('ul', { class: 'roster' });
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
    panel('Crew on shift', roster),
    current,
    panel('Timeline', el('ul', { class: 'legend', 'aria-label': 'Members' }, WORKERS.map((m) => el('li', {}, el('span', { class: `swatch m-${m.id}` }), m.name)), el('li', { class: 'tone-danger' }, '✕ crew killed'), el('li', { class: 'tone-warning' }, '◆ resumed, finished work not repeated')), trace),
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
    const shift = latestShift(data.shifts);
    const events = data.details.map((d) => d.events);
    sky.draw(data.details, now, data.drills, shift, data.runs);
    const active = running();
    const queued = caseCounts(caseRows(data.cases, data.details.map((d) => d.run))).queued;
    const over = shiftOver(events, now, shift);
    const text = active.length > 0 ? active.map(doingLine).join(' · ') : idleLine(queued, over, hhmm(shiftWindow(events, now, false, shift).end));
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
    swap(roster, rosterStatus(rows.map((r) => r.run), data.details.map((d) => d.run), now).map(rosterItem));
    swap(current, active.length > 0 ? data.details.filter((d) => d.run.outcome === 'running').map((d) => runningPanel(d, now)) : [empty('No case is running. Start the crew with npm run nightly.')]);
    swap(cases, rows.length > 0 ? casesTable(rows, now) : empty('No cases found. Add one with npm run build-cases.'));
  }

  function writeFeed() {
    const entries = data.details.flatMap(({ run, events }) => {
      const finishedAt = events.findIndex((e) => e.event === 'run.finished');
      return events.map((entry, i) => ({ runId: run.runId, caseId: run.caseId, entry, reopened: finishedAt >= 0 && i > finishedAt }));
    });
    for (const { shiftId, events } of data.shifts ?? []) entries.push(...events.map((entry) => ({ runId: shiftId, entry })));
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
