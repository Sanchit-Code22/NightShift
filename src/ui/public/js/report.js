// Morning report: night totals and one case file per case.
import { badge, codeBlock, diffBlock, el, gauge, logBadge, runLink } from './dom.js';
import { reportDiff } from './markdown.js';
import { formatMs } from './model.js';

const FILTERS = ['all', 'solved', 'unsolved', 'stopped'];

const section = (title, ...children) => el('section', {}, el('h4', {}, title), ...children);
const muted = (text) => el('p', { class: 'muted' }, text);

function totals(summary) {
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

function breakdown(score) {
  if (!score) return muted('The score is given when the run ends.');
  return el(
    'table',
    {},
    el('caption', {}, 'Confidence breakdown'),
    el('thead', {}, el('tr', {}, ['Part', 'Points', 'Max'].map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, score.parts.map((p) => el('tr', {}, el('td', {}, p.name), el('td', {}, String(p.points)), el('td', {}, String(p.max))))),
  );
}

function symptom(state) {
  const spec = state?.case;
  if (!spec) return muted('Intake did not run.');
  const field = (title, text) => el('details', {}, el('summary', {}, title), codeBlock(text ?? '', title));
  return el('div', {}, el('p', {}, spec.summary ?? ''), field('Input', spec.input), field('Expected output', spec.expectedOutput), field('Actual output', spec.actualOutput));
}

function after(state, outcome) {
  if (outcome === 'solved' && state.fix) {
    return el('p', { class: 'pass' }, `PASS: the repro test and the existing tests passed on commit ${state.fix.commit.slice(0, 10)}.`);
  }
  if (state?.feedback) return codeBlock(state.feedback, 'Output after the last attempt');
  return muted('No fix passed verification.');
}

function beforeAfter(state, outcome) {
  const before = state?.reproOutput ? codeBlock(state.reproOutput, 'Repro output before the fix') : muted('The repro test did not run.');
  return el('div', { class: 'compare' }, section('Before the fix', before), section('After the fix', after(state, outcome)));
}

function timeOfDeath(tod) {
  if (!tod) return muted('Not looked for.');
  if (tod.olderThanHistory) return el('p', {}, 'Older than the history: the oldest commit still fails the repro test.');
  if (!tod.commit) return el('p', {}, `Inconclusive: ${tod.inconclusive}.`);
  return el('p', {}, el('code', {}, tod.commit.slice(0, 10)), ` ${tod.subject} `, tod.verified ? badge('solved', 'verified') : badge('unsolved', 'not verified'));
}

function secondOpinion(second) {
  if (!second) return muted('Not run.');
  const kind = second.verdict === 'HOLDS' && !second.modified ? 'solved' : 'unsolved';
  return el(
    'div',
    {},
    el('p', {}, badge(kind, `verdict: ${second.verdict}`), second.modified ? ' It changed files; the changes were reverted.' : ''),
    el('details', {}, el('summary', {}, 'What it tried'), el('p', { class: 'wrap' }, second.summary)),
  );
}

function fix(detail) {
  const { state, report, run } = detail;
  if (!state?.fix) return muted('No verified fix.');
  const diff = reportDiff(report, run.runId);
  return el(
    'div',
    {},
    el('ul', { class: 'files' }, state.fix.changedFiles.map((f) => el('li', {}, el('code', {}, f)))),
    diff ? diffBlock(diff) : muted('No diff: the report file of this case belongs to another run, or holds none.'),
  );
}

function card(detail) {
  const { run, state, confidence } = detail;
  return el(
    'article',
    { class: `case-file card ${run.outcome}` },
    el(
      'header',
      {},
      el('h3', { class: 'tag' }, run.caseId),
      badge(run.outcome, run.outcome),
      logBadge(run.log),
      el('p', { class: 'muted' }, run.reason ?? '', ' · ', runLink(run.runId, 'open the full case'), ` · ${formatMs(run.activeMs)} · ${run.tirionRuns} Tirion runs`),
    ),
    el('div', { class: 'score-row' }, gauge(confidence?.score ?? null, run.outcome), breakdown(confidence)),
    section('Symptom', symptom(state)),
    beforeAfter(state, run.outcome),
    section('Time of death', timeOfDeath(state?.timeOfDeath)),
    section('Second opinion', secondOpinion(state?.secondOpinion)),
    section('Changed files and fix', fix(detail)),
  );
}

// details holds one run detail per case that has a run. filter is kept by the caller.
export function renderReport({ summary, details, runs }, filter, onFilter) {
  const shown = details.filter((d) => filter === 'all' || d.run.outcome === filter);
  const buttons = FILTERS.map((name) => {
    const button = el('button', { type: 'button', 'aria-pressed': String(name === filter), 'data-filter': name }, name);
    button.addEventListener('click', () => onFilter(name));
    return button;
  });
  const chains = el('ul', { class: 'chains', 'aria-label': 'Log chain of each run' }, runs.map((r) => el('li', {}, runLink(r.runId), ' ', logBadge(r.log))));
  return el(
    'div',
    { class: 'report' },
    el('h2', {}, 'Morning report'),
    totals(summary),
    el('details', {}, el('summary', {}, `Log chains of all ${runs.length} runs: ${runs.filter((r) => r.log.ok).length} verified`), chains),
    el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter cases' }, buttons),
    el('div', { class: 'cards' }, shown.length > 0 ? shown.map(card) : muted('No case matches this filter.')),
  );
}
