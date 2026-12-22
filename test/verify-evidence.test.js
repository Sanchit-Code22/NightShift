import { describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatResult, main, verifyEvidence, workingMs } from '../scripts/verify.js';
import { appendEvent } from '../src/crew/log.js';
import { git } from '../src/util.js';

const RUN = 'case-001-20261222190000';
const COMMIT = 'a'.repeat(40);

// A project with logs written by the real log writer, at the times given.
function project() {
  const tmp = mkdtempSync(join(tmpdir(), 'verify-'));
  const root = join(tmp, 'project');
  const workspaces = join(tmp, 'workspaces');
  mkdirSync(join(root, 'runs'), { recursive: true });
  return {
    root,
    workspaces,
    file: (name) => join(root, 'runs', `${name}.jsonl`),
    log(name, events) {
      for (const [ts, event, data] of events) appendEvent(this.file(name), event, data, () => new Date(ts));
    },
    state(name, state) {
      mkdirSync(join(root, 'runs', name), { recursive: true });
      writeFileSync(join(root, 'runs', name, 'state.json'), JSON.stringify(state));
    },
    check: () => verifyEvidence({ root, workspaces }),
  };
}

function solvedRun(p, commit = COMMIT) {
  p.log(RUN, [
    ['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }],
    ['2026-12-22T19:01:00Z', 'step.finished', { step: 'treat-1', summary: { commit } }],
    ['2026-12-22T19:02:00Z', 'run.finished', { outcome: 'solved' }],
  ]);
  p.state(RUN, { outcome: 'solved', reproduced: true, attempts: [{}], fix: { commit }, timeOfDeath: { verified: true }, secondOpinion: { verdict: 'HOLDS' } });
}

describe('verify', () => {
  it('reports outcome, attempts and confidence, and says what it could not check', () => {
    const p = project();
    solvedRun(p);
    const result = p.check();
    assert.deepStrictEqual(result.cases, [{ runId: RUN, caseId: 'case-001', outcome: 'solved', attempts: 1, confidence: 100, fixCommit: COMMIT, fixStatus: 'not checked', problems: [] }]);
    assert.strictEqual(result.ok, true);
    assert.match(formatResult(result), /VERIFIED, but 1 fix commit\(s\) not checked/);
  });

  it('looks for the fix commit in the workspace', () => {
    const p = project();
    const ws = join(p.workspaces, 'case-001');
    mkdirSync(ws, { recursive: true });
    git(ws, ['init', '-q']);
    git(ws, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'fix']);
    solvedRun(p, git(ws, ['rev-parse', 'HEAD']).trim());
    assert.strictEqual(p.check().cases[0].fixStatus, 'found');
    assert.match(formatResult(p.check()), /\nVERIFIED$/);

    const q = { ...project(), workspaces: p.workspaces };
    solvedRun(q);
    assert.deepStrictEqual(verifyEvidence(q).problems, [`${RUN}: the fix commit does not exist`]);
  });

  it('finds an edited log, an empty log and a cut-off line', () => {
    const p = project();
    solvedRun(p);
    writeFileSync(p.file(RUN), readFileSync(p.file(RUN), 'utf8').replace('19:01:00', '19:01:30'));
    writeFileSync(p.file('empty'), '');
    writeFileSync(p.file('cut'), '{"seq":0,"ts"');
    writeFileSync(p.file('odd'), '{"seq":0,"ts":"never","event":"x"}\nnull\n');
    const result = p.check();
    assert.deepStrictEqual(result.logs.map((l) => l.ok), [false, false, false, false]);
    assert.match(formatResult(result), new RegExp(`BROKEN {2}runs/${RUN}.jsonl line 2`));
  });

  it('finds a state that does not agree with the log', () => {
    const p = project();
    p.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}], ['2026-12-22T19:01:00Z', 'run.finished', { outcome: 'unsolved' }]]);
    assert.match(p.check().problems[0], /state.json is missing/);
    p.state(RUN, { outcome: 'solved', fix: {} });
    assert.match(p.check().problems[0], /state.json says solved, the log says unsolved/);
    writeFileSync(join(p.root, 'runs', RUN, 'state.json'), '{');
    assert.match(p.check().problems[0], /not valid JSON/);
  });

  it('does not call an open run broken', () => {
    const p = project();
    p.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}]]);
    assert.deepStrictEqual([p.check().ok, p.check().cases[0].outcome], [true, 'unfinished']);
  });

  it('measures a shift: hours, gaps over 10 minutes, crashes and resumes', () => {
    const p = project();
    p.log('shift-20261222190000', [
      ['2026-12-22T19:00:00Z', 'shift.started', {}],
      ['2026-12-22T21:30:00Z', 'shift.finished', {}],
    ]);
    const lines = [];
    for (let min = 10; min <= 140; min += 10) {
      if (min !== 70) lines.push([new Date(Date.parse('2026-12-22T19:00:00Z') + min * 60_000).toISOString(), 'step.started', { step: 'intake' }]);
    }
    lines.splice(6, 0, ['2026-12-22T20:20:00Z', 'run.resumed', { fromSuperstep: 3 }]);
    p.log(RUN, lines);
    const [shift] = p.check().shifts;
    assert.deepStrictEqual([shift.startedAt, shift.endedAt, shift.hours, shift.lastEvent], ['2026-12-22T19:00:00.000Z', '2026-12-22T21:30:00.000Z', 2.5, 'shift.finished']);
    assert.deepStrictEqual(shift.gaps, [{ from: '2026-12-22T20:00:00.000Z', to: '2026-12-22T20:20:00.000Z', ms: 1_200_000 }]);
    assert.deepStrictEqual(shift.resumes, [{ file: `runs/${RUN}.jsonl`, crashed: true, stoppedAt: '2026-12-22T20:00:00.000Z', resumedAt: '2026-12-22T20:20:00.000Z', fromSuperstep: 3 }]);
    assert.match(formatResult(p.check()), /at least 6 hours: NO\. Working on a case for 1\.83 of 2\.50 hours\n.*0 case run\(s\) finished, 0 solved\n.*1 gap\(s\) over 10 minutes, 1 crash\(es\)/);
  });

  it('does not count idle time or the same time twice as work', () => {
    const at = (min, event = 'step.started') => ({ ts: new Date(min * 60_000).toISOString(), event, data: {} });
    const logs = [{ events: [at(0), at(20)] }, { events: [at(10), at(30)] }, { events: [at(50), at(55, 'run.resumed'), at(100)] }];
    assert.strictEqual(workingMs(logs, 5 * 60_000, 60 * 60_000), 30 * 60_000);
  });

  it('knows both kinds of resume, and that a stop after a failure is not a crash', () => {
    const p = project();
    p.log(RUN, [
      ['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }],
      ['2026-12-22T19:01:00Z', 'run.started', { fromSuperstep: 2 }],
      ['2026-12-22T19:02:00Z', 'run.failed', { error: 'model down' }],
      ['2026-12-22T19:03:00Z', 'run.resumed', { fromSuperstep: null }],
    ]);
    assert.deepStrictEqual(p.check().resumes.map((r) => [r.crashed, r.fromSuperstep]), [[true, 2], [false, null]]);
  });

  it('counts a supervised crash once, from the case log', () => {
    const p = project();
    p.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }], ['2026-12-22T19:05:00Z', 'run.resumed', { fromSuperstep: 3 }]]);
    p.log('supervisor-20261222185000', [['2026-12-22T18:50:00Z', 'drill.armed', {}], ['2026-12-22T19:01:00Z', 'drill.kill', { runId: RUN }], ['2026-12-22T19:05:01Z', 'drill.resumed', { runId: RUN, fromSuperstep: 3 }]]);
    assert.deepStrictEqual(p.check().resumes.map((r) => r.file), [`runs/${RUN}.jsonl`]);
  });

  it('accepts a fix that was changed for SonarQube, and checks the gate result against the log', () => {
    const p = project();
    const [sha, fixed] = ['b'.repeat(40), 'c'.repeat(40)];
    p.log(RUN, [
      ['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }],
      ['2026-12-22T19:01:00Z', 'step.finished', { step: 'treat-1', summary: { commit: COMMIT } }],
      ['2026-12-22T19:02:00Z', 'step.finished', { step: 'gate-fix', summary: { commit: fixed } }],
      ['2026-12-22T19:03:00Z', 'gate.result', { status: 'FAILED', sha }],
      ['2026-12-22T19:04:00Z', 'run.finished', { outcome: 'solved' }],
    ]);
    const state = { outcome: 'solved', reproduced: true, attempts: [{}], fix: { commit: fixed }, gate: { status: 'FAILED', sha } };
    p.state(RUN, state);
    assert.deepStrictEqual([p.check().problems, p.check().cases[0].attempts], [[], 1]);
    assert.match(formatResult(p.check()), /SonarQube gate FAILED/);
    p.state(RUN, { ...state, gate: { status: 'PASSED', sha } });
    assert.deepStrictEqual(p.check().problems, [`${RUN}: the gate result in state.json is not the one in the log`]);
    p.log(`${RUN}-gate`, [['2026-12-23T08:00:00Z', 'gate.result', { status: 'PASSED', sha }]]);
    p.state(RUN, state);
    const later = p.check();
    assert.deepStrictEqual([later.problems, later.shifts, later.cases[0].gate.status], [[], [], 'PASSED']);
  });

  it('writes the list of hashes, changes no evidence, and exits non-zero when something is broken', () => {
    const p = project();
    const out = [];
    const argv = [`--root=${p.root}`, `--workspaces=${p.workspaces}`];
    assert.strictEqual(main(argv, {}, (l) => out.push(l)), 1); // no logs
    solvedRun(p);
    writeFileSync(join(p.root, 'runs', 'state.json.1.tmp'), 'x');
    const before = readFileSync(p.file(RUN), 'utf8');
    assert.strictEqual(main(argv, {}, (l) => out.push(l)), 0);
    assert.strictEqual(readFileSync(p.file(RUN), 'utf8'), before);
    const list = readFileSync(join(p.root, 'docs', 'evidence-sha256.txt'), 'utf8');
    assert.match(list, new RegExp(`^[0-9a-f]{64} {2}runs/${RUN}\\.jsonl\\n[0-9a-f]{64} {2}runs/${RUN}/state\\.json\\n$`));
    writeFileSync(p.file(RUN), before.replace('solved', 'better'));
    assert.strictEqual(main(argv, {}, (l) => out.push(l)), 1);
  });
});
