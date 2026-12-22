// Case detail: every event of a run and the rendered report.
import { badge, el, logBadge, markdown, resumedBadge } from './dom.js';
import { parseMarkdown } from './markdown.js';
import { describeEvent, resumeNote } from './model.js';

function eventRow(e) {
  const resumed = e.event === 'run.resumed';
  return el(
    'tr',
    { class: resumed ? 'resumed' : undefined },
    el('td', {}, String(e.seq)),
    el('td', {}, new Date(e.ts).toLocaleTimeString()),
    el('td', {}, el('code', {}, e.event)),
    el('td', {}, resumed ? resumeNote(e) : describeEvent(e)),
  );
}

function eventTable(events) {
  return el(
    'div',
    { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Events' },
    el(
      'table',
      {},
      el('thead', {}, el('tr', {}, ['#', 'Time', 'Event', 'Details'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, events.map(eventRow)),
    ),
  );
}

function reportPanel(run, report) {
  if (!report) return el('p', { class: 'muted' }, 'No report has been written for this case yet.');
  const other = !report.split('\n').includes(`Run: ${run.runId}`);
  return el(
    'div',
    {},
    other ? el('p', { class: 'notice' }, 'Note: this report was written by another run of the same case.') : undefined,
    markdown(parseMarkdown(report)),
  );
}

export function renderDetail({ run, events, report }) {
  return el(
    'div',
    { class: 'detail' },
    el('h2', {}, el('span', { class: 'tag' }, run.caseId), ' ', el('code', {}, run.runId)),
    el('p', {}, badge(run.outcome, run.outcome), ' ', logBadge(run.log), ' ', run.resumed ? resumedBadge() : undefined, ' ', run.reason ?? ''),
    el('section', { class: 'case-file' }, el('h3', {}, `Events (${events.length})`), eventTable(events)),
    el('section', { class: 'case-file' }, el('h3', {}, 'Report'), reportPanel(run, report)),
  );
}
