// Run detail: Overview, Hand-offs, Fix and Log.
import { avatar } from './avatar.js';
import { memberById } from './crew.js';
import { badge, clock, codeBlock, disclosure, el, empty, logBadge, logResult, markdown, panel, shiftTime, statusBadge, swap, table, td, verdictBadge } from './dom.js';
import { icon } from './icons.js';
import { parseDiff, parseMarkdown, reportDiff } from './markdown.js';
import { causeText, eventLine, firstDifference, formatMs, resumeNote } from './model.js';
import { resumedFrom } from './night.js';
import { handoffs, liveAction } from './team.js';

const TABS = [
  ['overview', 'Overview'],
  ['handoffs', 'Hand-offs'],
  ['fix', 'Fix'],
  ['log', 'Log'],
];

const CHECKS = {
  'repro test failed before the fix': 'Reproduced before the fix',
  'repro and existing tests pass on the fix': 'Tests pass on the fix',
  'time of death found and verified': 'Time of death found and verified',
  'fix found with few attempts': 'Fixed in few attempts',
  'second opinion could not break the fix': 'Second opinion could not break it',
};

let chosen = { runId: undefined, tab: 'overview' };

function symptom(state) {
  const spec = state?.case;
  if (!spec) return panel('Symptom', empty('Intake did not run, so the case was not read. Check the Log tab for the error.'));
  const part = (title, text) => el('div', {}, el('h3', {}, title), codeBlock(text ?? '', title));
  return panel('Symptom', el('p', {}, spec.summary ?? ''), disclosure('symptom', 'Input, expected and actual', part('Input', spec.input), part('Expected', spec.expectedOutput), part('Actual', spec.actualOutput)));
}

function cause(state) {
  const text = causeText(state);
  return panel('Cause', text ? markdown(parseMarkdown(text)) : empty('Not established: no fix passed verification.'));
}

const statusRow = (name, tone, text) => el('p', { class: 'status-line' }, icon(name, tone), text);

function before(state) {
  if (!state?.reproOutput) return panel('Before the fix', empty('The repro test did not run.'));
  const full = disclosure('before', 'Show full output', codeBlock(state.reproOutput, 'Repro output before the fix'));
  if (!state.reproduced) return panel('Before the fix', statusRow('alert-triangle', 'warning', 'The bug was not reproduced'), full);
  const diff = firstDifference(state.reproOutput);
  const heading = state.reproOutput.startsWith('FAIL: output differs') ? 'Failed: output differs' : 'Failed';
  return panel(
    'Before the fix',
    statusRow('x-circle', 'danger', heading),
    diff
      ? el(
          'dl',
          { class: 'difference' },
          el('dt', {}, `Expected, line ${diff.line}`),
          el('dd', { class: 'expected' }, diff.expected),
          el('dt', {}, `Actual, line ${diff.line}`),
          el('dd', { class: 'actual' }, diff.actual),
        )
      : undefined,
    full,
  );
}

function after(state, outcome) {
  if (outcome === 'solved' && state?.fix) {
    return panel(
      'After the fix',
      statusRow('check-circle', 'success', 'Passed: repro test and existing tests'),
      el('p', { class: 'muted' }, 'Verified on commit ', el('span', { class: 'mono' }, state.fix.commit.slice(0, 10))),
    );
  }
  if (state?.feedback) {
    return panel('After the last attempt', statusRow('x-circle', 'danger', 'Failed verification'), disclosure('after', 'Show full output', codeBlock(state.feedback, 'Output after the last attempt')));
  }
  return panel('After the fix', empty(outcome === 'running' ? 'Not verified yet.' : 'No fix passed verification.'));
}

function timeOfDeathBody(tod) {
  if (!tod) return empty('Not looked for yet, or the case ended before this step.');
  if (tod.commit) {
    return [
      el('p', { class: 'status-line' }, icon('git-commit'), el('span', { class: 'mono' }, tod.commit.slice(0, 10)), tod.subject ?? ''),
      el('p', { class: tod.verified ? 'muted' : 'tone-warning' }, tod.verified ? 'Verified: the test fails at this commit and passes at its parent.' : 'Not verified.'),
    ];
  }
  const why = tod.olderThanHistory ? 'The oldest commit in the history still fails the repro test.' : tod.inconclusive;
  return [el('p', { class: 'status-line tone-warning' }, icon('alert-triangle'), 'Inconclusive'), el('p', { class: 'muted' }, why)];
}

function secondOpinion(second) {
  if (!second) return panel('Second opinion', empty('Not asked for. It runs after a fix passes verification.'));
  return panel(
    'Second opinion',
    el('p', {}, verdictBadge(second)),
    second.modified ? el('p', { class: 'tone-warning' }, 'It changed files; the changes were reverted.') : undefined,
    second.verdict === 'COULD_NOT_CHECK' ? el('p', { class: 'muted' }, 'The Tirion call failed, so this fix was not checked.') : undefined,
    disclosure('second', 'Reasoning', markdown(parseMarkdown(second.summary ?? ''))),
  );
}

function breakdown(confidence) {
  if (!confidence) return panel('Confidence breakdown', empty('Scored when the run ends.'));
  const rows = confidence.parts.map((p) =>
    el('tr', {}, td(CHECKS[p.name] ?? p.name), td(el('progress', { class: 'part', max: p.max, value: p.points, 'aria-label': p.name })), td(`${p.points} / ${p.max}`, 'num')),
  );
  return panel('Confidence breakdown', table('Confidence breakdown', ['Check', 'Share', ['Points', 'num']], rows));
}

function overview({ state, run, confidence }) {
  return [
    symptom(state),
    cause(state),
    el('div', { class: 'pair' }, before(state), after(state, run.outcome)),
    panel('Time of death', timeOfDeathBody(state?.timeOfDeath)),
    secondOpinion(state?.secondOpinion),
    breakdown(confidence),
  ];
}

const HANDOFF_ICONS = { done: ['check-circle', 'success'], failed: ['x-circle', 'danger'], warning: ['alert-triangle', 'warning'], running: ['loader', 'running'] };

function handoffRow(h, run, transcripts) {
  const member = memberById(h.member);
  const attempt = h.attempt ? `, attempt ${h.attempt}` : '';
  const calls = h.calls.length;
  return el(
    'li',
    {},
    avatar(member),
    el(
      'div',
      { class: 'handoff-body' },
      el('p', {}, el('strong', {}, member.name), el('span', { class: 'muted' }, ` · ${member.kindLabel}`)),
      el('p', {}, `${member.role}${attempt}`),
      el('p', { class: 'status-line' }, icon(...HANDOFF_ICONS[h.status]), h.status === 'running' ? `${member.name} ${liveAction(run)}` : h.result),
      member.kind === 'ai' ? el('p', { class: 'muted' }, `${calls} Tirion ${calls === 1 ? 'call' : 'calls'}`) : undefined,
      h.calls.map((call) => {
        const saved = transcripts.find((t) => t.run === call.run && t.role === call.role);
        if (!saved) return undefined;
        return disclosure(`transcript-${call.run}`, 'Tirion transcript', markdown(parseMarkdown(saved.reply)));
      }),
    ),
    el('span', { class: 'mono muted' }, formatMs(h.ms)),
  );
}

const crashRow = (c) =>
  el(
    'li',
    { class: 'crash' },
    icon('alert-triangle', 'danger'),
    el(
      'div',
      { class: 'handoff-body' },
      el('p', {}, el('strong', { class: 'tone-danger' }, 'Crew killed'), el('span', { class: 'muted' }, ` · ${shiftTime(c.stoppedAt)}`)),
      el('p', {}, el('strong', { class: 'tone-success' }, resumedFrom(c.fromSuperstep)), el('span', { class: 'muted' }, ` · ${shiftTime(c.resumedAt)}`)),
    ),
    el('span', { class: 'mono muted', title: 'Time the crew was down' }, formatMs(Date.parse(c.resumedAt) - Date.parse(c.stoppedAt))),
  );

function handoffTab({ run, events, state, transcripts = [] }) {
  const now = Date.now();
  const list = handoffs(events, run.outcome, state, now);
  if (list.length === 0) return [panel('Hand-offs', empty('No step has started yet.'))];
  // Each crash stands between the step it cut off and the step that was taken up again.
  const rows = list.map((h) => ({ at: h.start, node: handoffRow(h, run, transcripts) }));
  const crashes = run.crashes.map((c) => ({ at: Date.parse(c.resumedAt), node: crashRow(c) }));
  const nodes = [...crashes, ...rows].sort((a, b) => a.at - b.at).map((r) => r.node);
  return [panel('Hand-offs', el('ol', { class: 'handoffs' }, nodes))];
}

const counts = (file) => el('span', { class: 'change mono' }, el('span', { class: 'tone-success' }, `+${file.added}`), el('span', { class: 'tone-danger' }, `−${file.removed}`));

function diffView(file) {
  const lines = file.lines.map((line) =>
    el('tr', { class: line.kind }, el('td', { class: 'ln' }, line.old), el('td', { class: 'ln' }, line.new), el('td', { class: 'src' }, line.text)),
  );
  return el(
    'section',
    { class: 'diff-file' },
    el('h3', {}, icon('file-text'), el('span', { class: 'mono' }, file.path), counts(file)),
    el('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': `Diff of ${file.path}` }, el('table', { class: 'diff' }, el('tbody', {}, lines))),
  );
}

function fix({ state, report, run }) {
  if (!state?.fix) return [panel('Fix', empty('No verified fix. The Log tab shows what was tried.'))];
  const diff = reportDiff(report, run.runId);
  const files = diff ? parseDiff(diff) : [];
  const list = state.fix.changedFiles.map((path) => {
    const file = files.find((f) => f.path === path);
    return el('li', {}, icon('file-text'), el('span', { class: 'mono' }, path), file ? counts(file) : undefined);
  });
  const missing = 'No diff to show: the report of this case is missing or was written by another run.';
  return [panel('Changed files', el('ul', { class: 'files' }, list)), files.length > 0 ? files.map(diffView) : empty(missing)];
}

const detailsOfEvent = (e) =>
  e.event === 'run.resumed'
    ? resumeNote(e)
    : Object.entries(e.data ?? {})
        .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
        .join(', ');

function logTab({ run, events }) {
  const rows = events.map((e) => el('tr', {}, td(e.seq, 'num'), td(clock(e.ts, true), 'num'), td(eventLine(e), 'event'), td(detailsOfEvent(e), 'mono details')));
  return [logResult(run.log), table('Events', [['Seq', 'num'], ['Time', 'num'], 'Event', 'Details'], rows)];
}

const BODIES = { overview, handoffs: handoffTab, fix, log: logTab };

function header({ run, confidence }) {
  // "fixed on attempt 1" is shown in the meta row; any other reason gets its own line.
  const fixed = /^fixed on attempt \d+$/.test(run.reason ?? '');
  const meta = [
    ...(fixed ? [['Result', run.reason.replace('f', 'F'), 'sr-only']] : []),
    ['Duration', formatMs(run.activeMs)],
    ['Attempts', run.attempts],
    ['Tirion calls', run.tirionRuns],
    ['Started', run.startedAt ? shiftTime(run.startedAt) : '–'],
  ];
  return el(
    'header',
    { class: 'run-head' },
    el(
      'div',
      { class: 'run-title' },
      el('h1', {}, run.caseId),
      statusBadge(run.outcome),
      el('span', {}, confidence ? el('span', { class: 'mono' }, `${confidence.score} / 100`) : 'Not scored', el('span', { class: 'muted' }, ' confidence')),
      el('span', { class: 'spacer' }),
      run.crashes.length > 0 ? badge('alert-triangle', 'warning', 'Resumed after a crash') : undefined,
      logBadge(run.log),
    ),
    el('dl', { class: 'meta' }, meta.map(([name, value, hidden]) => el('div', {}, el('dt', { class: hidden }, name), el('dd', { class: 'mono' }, value)))),
    run.reason && !fixed ? el('p', { class: 'muted' }, run.reason) : undefined,
  );
}

// wanted: the tab the address asks for.
export function renderDetail(container, detail, wanted) {
  const { runId } = detail.run;
  if (chosen.runId !== runId || chosen.wanted !== wanted) chosen = { runId, wanted, tab: wanted ?? 'overview' };
  const tablist = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Run sections' });
  const body = el('div', { class: 'tab-body', role: 'tabpanel', id: 'tab-body' });

  function show(tab) {
    chosen.tab = tab;
    for (const button of tablist.children) {
      const selected = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    body.setAttribute('aria-labelledby', `tab-${tab}`);
    swap(body, BODIES[tab](detail));
  }

  for (const [name, label] of TABS) {
    const button = el('button', { type: 'button', role: 'tab', id: `tab-${name}`, 'aria-controls': 'tab-body', 'data-tab': name, 'data-key': `tab-${name}` }, label);
    button.addEventListener('click', () => show(name));
    tablist.append(button);
  }
  tablist.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const at = TABS.findIndex(([name]) => name === chosen.tab);
    show(TABS[(at + step + TABS.length) % TABS.length][0]);
    tablist.querySelector('[aria-selected="true"]').focus();
  });
  show(chosen.tab);

  // A redraw of the same run keeps the open sections and the focus.
  swap(container, el('div', { class: 'page' }, header(detail), tablist, body));
}
