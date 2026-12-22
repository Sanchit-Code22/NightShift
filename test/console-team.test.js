// The crew as the screens show it: members, hand-offs, roster, feed lines and figures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CREW, memberOfEvent, signedName } from '../src/ui/public/js/crew.js';
import { ICONS } from '../src/ui/public/js/icons.js';
import { laneTrace, parseRoute, stepStrip } from '../src/ui/public/js/model.js';
import { chain, crewStats, handoffs, rosterStatus, teamLine } from '../src/ui/public/js/team.js';

const at = (second) => new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString();
const ev = (event, data = {}, second = 0) => ({ event, data, ts: at(second) });
const step = (name, summary, from, to) => [ev('step.started', { step: name }, from), ev('step.finished', { step: name, ms: (to - from) * 1000, summary }, to)];

const events = [
  ev('run.started'),
  ...step('intake', {}, 1, 2),
  ...step('reproduce', { reproduced: true }, 2, 3),
  ...step('bisect', { inconclusive: 'cannot build' }, 3, 5),
  ev('step.started', { step: 'treat-1' }, 5),
  ev('tirion.started', { role: 'treat', run: 1 }, 6),
  ev('step.finished', { step: 'treat-1', ms: 4000, summary: { commit: 'a', status: 'succeeded', files: 2 } }, 9),
  ...step('verify-1', { verified: false, attempt: 1 }, 9, 10),
  ev('step.started', { step: 'treat-2' }, 10),
  ev('tirion.started', { role: 'treat', run: 2 }, 11),
];
const state = { reproOutput: 'FAIL: output differs\n' };
const run = { caseId: 'case-007', step: 'treat-2', outcome: 'running', steps: stepStrip(events, 'running') };

test('there are eight members and each has an icon; only Tirion members are AI', () => {
  assert.equal(CREW.length, 8);
  for (const m of CREW) assert.ok(ICONS[m.icon], m.name);
  assert.deepEqual(CREW.filter((m) => m.kind === 'ai').map(signedName), ['Surgeon (Tirion)', 'Second opinion (Tirion)']);
  assert.deepEqual(parseRoute('#/crew'), { name: 'crew' });
});

test('every event belongs to a member', () => {
  const id = (event, data) => memberOfEvent(ev(event, data)).id;
  assert.equal(id('step.failed', { step: 'verify-2' }), 'verifier');
  assert.equal(id('tirion.retry', { role: 'second-opinion' }), 'second-opinion');
  assert.equal(id('tirion.started', { role: 'treat' }), 'surgeon');
  assert.equal(id('case.ended', { reason: 'limit' }), 'coordinator');
  assert.equal(id('run.resumed'), 'coordinator');
});

test('hand-offs carry results and Tirion calls, and a cut-off step is not called done', () => {
  const list = handoffs(events, 'running', state, Date.parse(at(20)));
  assert.deepEqual(list.map((h) => h.result).slice(0, 5), ['Workspace ready', 'Reproduced: output differs', 'Bisect inconclusive', 'Fix ready: 2 files', 'Rejected attempt 1']);
  assert.deepEqual([list.at(-1).status, list.at(-1).calls.length, list.at(-1).ms], ['running', 1, 10_000]);
  const cut = handoffs([...events, ev('run.resumed', {}, 30), ...step('treat-2', {}, 31, 32)], 'running', state);
  assert.equal(cut.at(-2).status, 'failed');
  assert.match(cut.at(-2).result, /Cut off/);
  assert.equal(laneTrace(events, 'running', Date.parse(at(20))).segments[3].member, 'surgeon');
});

test('the chain and the roster say who is working and who waits', () => {
  const links = chain({ run, events, state });
  assert.equal(links.find((l) => l.action).action, 'Surgeon is writing a fix, attempt 2 of 3');
  assert.equal(links.find((l) => l.member.id === 'verifier').result, 'Rejected attempt 1');
  const roster = rosterStatus([run, undefined], [{ ...run, checkpointAt: at(10) }], Date.parse(at(200)));
  const text = (id) => roster.find((r) => r.member.id === id).text;
  assert.match(text('coordinator'), /^Shift: 0 of 2 cases · checkpoint saved \d\d:\d\d$/);
  assert.equal(text('surgeon'), 'Working on case-007 · 3m');
  assert.equal(text('second-opinion'), 'Waiting for Surgeon');
  assert.equal(text('intake'), 'Idle');
});

test('feed lines name the member', () => {
  const line = (entry, reopened) => {
    const l = teamLine(entry, 'case-007', reopened);
    return `${l.name} ${l.text}`;
  };
  assert.equal(line(ev('tirion.started', { role: 'treat' })), 'Surgeon (Tirion) started a fix on case-007');
  assert.equal(line(ev('verify.failed', { attempt: 1, failure: 'repro test did not pass (exit 1):\nx' })), 'Verifier rejected attempt 1: repro test still fails');
  assert.equal(line(ev('run.resumed', { fromSuperstep: 3 })), 'Coordinator resumed case-007 from checkpoint after a crash');
  assert.equal(line(ev('run.resumed', { fromSuperstep: 3 }), true), 'Coordinator opened case-007 again');
});

test('shift events are the Coordinator speaking', () => {
  const line = (event, data) => {
    const l = teamLine(ev(event, data));
    return `${l.name} ${l.text}`;
  };
  assert.equal(line('shift.round', { round: 2, cases: 7 }), 'Coordinator started round 2: 7 unsolved cases get a second try');
  assert.equal(line('shift.round', { round: 2, cases: 1 }), 'Coordinator started round 2: 1 unsolved case gets a second try');
  assert.equal(line('shift.round', { round: 1, cases: 48 }), 'Coordinator started round 1: 48 cases');
  assert.equal(line('shift.round', { round: 'resume', cases: 1 }), 'Coordinator is resuming 1 case after a crash');
  assert.equal(line('shift.round', { round: 'recheck', cases: 3 }), 'Coordinator started the re-check: 3 cases solved before, run again');
  assert.equal(line('shift.deadline', { minutesLeft: 35 }), 'Coordinator stopped starting new cases: 35 minutes left');
  assert.equal(line('shift.started', { cases: 48, untilLocal: '06:00' }), 'Coordinator started the night shift: 48 cases, until 06:00');
  assert.equal(line('shift.stopped', { reason: 'model unavailable' }), 'Coordinator stopped the shift: model unavailable');
});

test('figures are counted from the runs', () => {
  const stats = new Map(crewStats([{ run, state, events }]).map((s) => [s.id, s]));
  assert.equal(stats.get('surgeon').figure, 'Fixes accepted on first attempt 0/1');
  assert.equal(stats.get('surgeon').averageMs, 4000);
  assert.equal(stats.get('verifier').figure, 'Attempts rejected 1');
  assert.equal(stats.get('second-opinion').cases, 0);
  assert.equal(stats.get('second-opinion').averageMs, null);
});
