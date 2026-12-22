// For judges: each scoring point with links to its proof, and the checks of "npm run verify".
import { badge, clock, el, panel, shiftTime, swap, table, td } from './dom.js';
import { icon } from './icons.js';
import { crashWords, nightFacts, wentWrong } from './night.js';
import { handoffs } from './team.js';
import { memberById } from './crew.js';

const REPO = 'https://github.com/Sanchit-Code22/NightShift';
const file = (path) => `${REPO}/blob/main/${path}`;
// Put the link of the video here once it is uploaded.
export const VIDEO_URL = '';

const FULL_SHIFT_HOURS = 6;
const MAX_LINKS = 4;

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sum = (list, pick) => list.reduce((total, x) => total + pick(x), 0);
const runHref = (run, tab) => `#/run/${run.runId}${tab ? `/${tab}` : ''}`;

export const hoursText = (hours) => `${Math.floor(Math.round(hours * 60) / 60)}h ${Math.round(hours * 60) % 60}m`;

// A solved run whose fix survived the second opinion shows the whole chain best.
const showcase = (details) => details.find((d) => d.run.outcome === 'solved' && d.state?.secondOpinion?.verdict === 'HOLDS') ?? details.find((d) => d.run.outcome === 'solved');

const linksTo = (runs, tab) => runs.slice(0, MAX_LINKS).map((r) => ({ text: r.caseId, href: runHref(r, tab) }));

function sonarProof(details, runs) {
  const verdicts = details.map((d) => d.state?.secondOpinion?.verdict).filter(Boolean);
  const checked = details.filter((d) => d.state?.secondOpinion);
  const held = verdicts.filter((v) => v === 'HOLDS').length;
  const broken = verdicts.filter((v) => v === 'BROKEN').length;
  return [
    { text: 'The SonarQube gate failed on path traversal. The code was fixed, not the rule, and the gate passed.', links: [{ text: 'PR #2', href: `${REPO}/pull/2` }] },
    { text: 'Tirion fixed the SonarQube findings on the crash-drill work.', links: [{ text: 'Commit 886eb30', href: `${REPO}/commit/886eb30` }] },
    { text: `${count(sum(runs, (r) => r.tirionRuns), 'Tirion call')} in the logs. The replies are on the Hand-offs tab of a run, on the computer that ran the crew.`, links: linksTo(checked.map((d) => d.run), 'handoffs') },
    { text: `A second Tirion tried to break ${count(checked.length, 'fix', 'fixes')}: ${held} held, ${broken} broken, ${verdicts.length - held - broken} could not be checked.`, links: linksTo(checked.map((d) => d.run)) },
  ];
}

function omegaProof(runs) {
  const crashed = runs.filter((r) => r.crashes.length > 0);
  const saved = sum(runs, (r) => r.checkpoints);
  return [
    { text: saved > 0 ? `${count(saved, 'checkpoint')} saved, one after every step.` : 'A checkpoint is saved after every step. The files stay on the computer that ran the crew; none are here.', links: [{ text: 'Crew page', href: '#/crew' }] },
    crashed.length > 0
      ? { text: `${count(crashed.length, 'run')} killed and resumed from the last checkpoint.`, links: linksTo(crashed, 'handoffs') }
      : { text: 'No run has been killed and resumed yet.', links: [] },
    { text: 'The workflow: one Omega step per crew member, with resume.', links: [{ text: 'workflow.js', href: file('src/crew/workflow.js') }] },
  ];
}

function chainProof(details) {
  const best = showcase(details);
  if (!best) return [{ text: 'No case is solved yet.', links: [] }];
  const steps = handoffs(best.events, best.run.outcome, best.state).filter((h) => h.finished);
  return [{ text: steps.map((h) => `${memberById(h.member).name}: ${h.result}`).join(' → '), links: [{ text: `Hand-offs of ${best.run.caseId}`, href: runHref(best.run, 'handoffs') }] }];
}

const shiftText = (s) => `${shiftTime(s.startedAt)} to ${shiftTime(s.endedAt)}: ${hoursText(s.hours)}, ${hoursText(s.workingHours)} of it working on a case.`;

// The longest logged night. verify lists shift logs and the logs of supervised shifts.
export const longestShift = (shifts) => shifts.reduce((best, s) => (best && best.hours >= s.hours ? best : s), undefined);

function unsolvedText(details, unsolved) {
  if (details.length === 0) return 'No case has run yet.';
  return unsolved ? `Not solved: ${unsolved.items.map((i) => `${i.runs.length} × ${i.text}`).join('; ')}.` : 'Every case that ran is solved.';
}

function nightProof(details, runs, verified) {
  const longest = longestShift(verified.shifts);
  const facts = nightFacts(runs);
  const unsolved = wentWrong(details, runs).find((s) => s.title.startsWith('Unsolved'));
  return [
    { text: longest ? `Longest shift: ${shiftText(longest)}` : 'No full shift is in the logs yet.', links: [{ text: 'Live timeline', href: '#/live' }] },
    { text: crashWords(facts), links: linksTo(runs.filter((r) => r.crashes.length > 0), 'handoffs') },
    { text: unsolvedText(details, unsolved), links: [{ text: 'What went wrong', href: '#/report' }] },
    { text: 'Tirion may only touch the workspace of its case. It has no network, and a request that needs approval is refused.', links: [{ text: 'tirion.js', href: file('src/crew/tirion.js') }] },
  ];
}

// The scoring points with their proof: [{ title, points, proof: [{ text, links }] }].
export function judgeRows({ details, runs, verified }) {
  return [
    { title: 'Tirion + SonarQube', points: 25, proof: sonarProof(details, runs) },
    { title: 'Omega', points: 25, proof: omegaProof(runs) },
    { title: 'Tools working together', points: 20, proof: chainProof(details) },
    { title: 'Would a real team leave this running?', points: 20, proof: nightProof(details, runs, verified) },
    { title: 'Video', points: 10, proof: [VIDEO_URL ? { text: 'The demo video.', links: [{ text: 'Watch', href: VIDEO_URL }] } : { text: 'The link comes here once the video is recorded.', links: [] }] },
  ];
}

// What "npm run verify" checks, as [name, ok (undefined: not a pass or fail), result].
export function checkRows(verified) {
  const intact = verified.logs.filter((l) => l.ok).length;
  const longest = longestShift(verified.shifts);
  const crashed = verified.resumes.filter((r) => r.crashed);
  const wrong = verified.cases.filter((c) => c.problems.length > 0).length;
  const fixes = verified.cases.filter((c) => c.fixStatus).length;
  const gaps = sum(verified.shifts, (s) => s.gaps.length);
  return [
    ['Log integrity', verified.logs.length > 0 && intact === verified.logs.length, `${intact} of ${verified.logs.length} hash chains intact`],
    ['Results match the logs', wrong === 0, wrong === 0 ? `${count(verified.cases.length, 'run')} checked, no difference` : `${count(wrong, 'run')} with a problem`],
    ['Hours', longest ? longest.hours >= FULL_SHIFT_HOURS : undefined, longest ? shiftText(longest) : 'No shift log yet'],
    ['Gaps over 10 minutes', verified.shifts.length > 0 ? gaps === 0 : undefined, verified.shifts.length > 0 ? `${gaps} in ${count(verified.shifts.length, 'shift log')}` : 'No shift log yet'],
    ['Crashes', undefined, crashed.length > 0 ? `${count(crashed.length, 'crash', 'crashes')} in the case logs, each followed by a resume` : 'None in the logs'],
    ['Fix commits', undefined, `${count(fixes, 'fix', 'fixes')} to look up. Run npm run verify where the workspaces are.`],
  ];
}

const link = ({ text, href }) => el('a', href.startsWith('#') ? { href } : { href, target: '_blank', rel: 'noopener noreferrer' }, text);

const proofItem = ({ text, links }) => el('li', {}, text, links.map((l) => [' ', link(l)]));

function okBadge(ok) {
  if (ok === undefined) return badge('circle', 'neutral', 'For information');
  return ok ? badge('check-circle', 'success', 'OK') : badge('alert-triangle', 'warning', 'Look here');
}

const SCORE_COLUMNS = ['Scoring point', ['Points', 'num'], 'Proof'];

export function renderJudges(container, data) {
  const { verified } = data;
  const scores = judgeRows(data).map((r) => el('tr', {}, td(el('strong', {}, r.title), 'wrap top'), td(r.points, 'num top'), td(el('ul', { class: 'proof' }, r.proof.map(proofItem)), 'wrap')));
  const checks = checkRows(verified).map(([name, ok, text]) => el('tr', {}, td(name), td(okBadge(ok)), td(text, 'wrap')));
  const crashes = verified.resumes.filter((r) => r.crashed).map((r) => el('li', {}, `${r.file}: cut off ${shiftTime(r.stoppedAt)}, resumed ${shiftTime(r.resumedAt)}`, r.fromSuperstep === null ? ' from the beginning' : ` from step ${r.fromSuperstep}`));
  swap(
    container,
    el(
      'div',
      { class: 'page' },
      el('header', { class: 'page-head' }, el('div', {}, el('h1', {}, 'For judges'), el('p', { class: 'subtitle' }, 'Every scoring point, with a link to its proof. The numbers are read from the logs.'))),
      table('Scoring points', SCORE_COLUMNS, scores),
      panel(
        'Log checks',
        el('p', { class: verified.ok ? 'callout' : 'callout danger' }, icon(verified.ok ? 'shield-check' : 'alert-triangle', verified.ok ? 'success' : 'danger'), verified.ok ? `No log was changed and every result matches its log. Checked at ${clock(Date.now())}.` : `Problems found: ${verified.problems.join('; ')}`),
        table('Log checks', ['Check', 'Result', 'Details'], checks),
        crashes.length > 0 ? el('ul', { class: 'proof mono' }, crashes) : undefined,
        el('p', { class: 'muted' }, 'Check it yourself in a terminal: ', el('code', {}, 'npm run verify')),
      ),
    ),
  );
}
