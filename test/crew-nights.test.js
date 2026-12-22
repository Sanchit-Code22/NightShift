import { describe, it } from 'node:test';
import assert from 'node:assert';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJson, writeJsonAtomic } from '../src/crew/files.js';
import { writeGrade } from '../src/crew/grade.js';
import { appendEvent } from '../src/crew/log.js';
import { nightOf, saveNights, trySaveNights, withoutLocalPaths } from '../src/crew/nights.js';
import { nightly } from '../src/crew/workflow.js';
import { makeWorld } from './helpers/synthetic.js';

const TZ = 'Asia/Kolkata';
const RUN = 'case-001-20261222190000';
const nightFile = (root, date) => readJson(join(root, 'docs', 'data', 'nights', `${date}.json`));
const onlyNight = (root) => {
  const { nights } = readJson(join(root, 'docs', 'data', 'nights.json'));
  assert.strictEqual(nights.length, 1);
  return nightFile(root, nights[0].date);
};

// A project root with hand-written logs. log(runId, [[iso time, event, data], ...]) adds lines.
function logs() {
  const root = mkdtempSync(join(tmpdir(), 'nights-test-'));
  const log = (runId, lines) => lines.forEach(([ts, event, data]) => appendEvent(join(root, 'runs', `${runId}.jsonl`), event, data, () => new Date(ts)));
  const state = (runId, extra) => writeJsonAtomic(join(root, 'runs', runId, 'state.json'), { runId, caseId: runId.slice(0, 8), attempts: [], ...extra });
  return { root, log, state, cfg: { root, workspaceRoot: join(root, 'ws'), timeZone: TZ } };
}

describe('nightOf', () => {
  it('gives the date of the evening, from noon to noon in the time zone', () => {
    assert.strictEqual(nightOf('2026-12-21T19:20:13.987Z', TZ), '2026-12-21'); // 00:50 on 22 December in India
    assert.strictEqual(nightOf('2026-12-22T06:29:59Z', TZ), '2026-12-21'); // 11:59
    assert.strictEqual(nightOf('2026-12-22T06:30:00Z', TZ), '2026-12-22'); // noon
    assert.strictEqual(nightOf('2026-12-31T20:00:00Z', TZ), '2026-12-31'); // over new year
  });
});

describe('withoutLocalPaths', () => {
  it('takes out project folders, home folders and user names in every spelling', () => {
    const cfg = { root: 'D:\\work\\crew', workspaceRoot: '/srv/ws' };
    const text = 'D:\\work\\crew\\a D:/work/crew/b D:\\\\work\\\\crew\\\\c /srv/ws/case-001 /Users/somebody/x C:\\Users\\somebody\\y C:\\\\Users\\\\somebody\\\\z /home/somebody/q';
    const out = withoutLocalPaths(text, cfg);
    assert.doesNotMatch(out, /somebody|D:|srv/);
    assert.match(out, /<project>\\a <project>\/b/);
    assert.strictEqual(withoutLocalPaths(undefined, cfg), '');
  });
});

describe('saveNights from logs', () => {
  it('counts a cut-off, leaves out the time the crew was down, and says so', () => {
    const w = logs();
    w.log(RUN, [
      ['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }],
      ['2026-12-22T19:00:10Z', 'tirion.started', { role: 'treat', run: 1 }],
      ['2026-12-22T20:00:00Z', 'run.resumed', { fromSuperstep: 4 }],
      ['2026-12-22T20:00:05Z', 'case.ended', { outcome: 'solved', reason: 'fixed on attempt 1' }],
      ['2026-12-22T20:00:06Z', 'step.finished', { step: 'second-opinion', ms: 1, summary: { verdict: 'BROKEN' } }],
      ['2026-12-22T20:00:07Z', 'run.finished', { outcome: 'solved' }],
    ]);
    w.state(RUN, { outcome: 'solved', reproduced: true, fix: { commit: 'c', branch: 'b', changedFiles: ['src/a.js'], diff: 'the diff' }, secondOpinion: { verdict: 'BROKEN', summary: 's' } });
    const [listed] = saveNights(w.cfg);
    const night = nightFile(w.root, '2026-12-22');
    assert.deepStrictEqual(listed, { date: '2026-12-22', file: 'nights/2026-12-22.json', startedAt: '2026-12-22T19:00:00.000Z', endedAt: '2026-12-22T20:00:07.000Z', ...night.summary });
    assert.strictEqual(night.summary.cutOffs, 1);
    assert.strictEqual(night.summary.activeMs, 17_000);
    assert.strictEqual(night.runs[0].evidence.fix.diff, 'the diff');
    assert.ok(night.runs[0].timeline.some((l) => l.text === 'Run was cut off' && l.at === '2026-12-22T19:00:10.000Z' && l.bad));
    assert.match(night.wentWrong.join('\n'), /cut off once/);
    assert.match(night.wentWrong.join('\n'), /second opinion broke the fix/);
    assert.match(night.needsYou[0], /did not confirm it/);
  });

  it('splits a run that is finished the next night', () => {
    const w = logs();
    w.log(RUN, [
      ['2026-12-22T19:00:00Z', 'run.started', { fromSuperstep: null }],
      ['2026-12-22T19:00:09Z', 'step.started', { step: 'bisect' }],
      ['2026-12-23T19:00:00Z', 'run.resumed', { fromSuperstep: 2 }],
      ['2026-12-23T19:00:05Z', 'case.ended', { outcome: 'unsolved', reason: 'no luck' }],
      ['2026-12-23T19:00:06Z', 'run.finished', { outcome: 'unsolved' }],
    ]);
    w.state(RUN, { outcome: 'unsolved' });
    assert.deepStrictEqual(saveNights(w.cfg).map((n) => n.date), ['2026-12-22', '2026-12-23']);
    const first = nightFile(w.root, '2026-12-22');
    assert.deepStrictEqual([first.summary.unfinished, first.summary.cutOffs, first.summary.activeMs], [1, 1, 9000]);
    assert.strictEqual(first.runs[0].evidence, undefined);
    assert.match(first.needsYou[0], /not finished/);
    const second = nightFile(w.root, '2026-12-23');
    assert.deepStrictEqual([second.summary.unsolved, second.summary.cutOffs, second.summary.activeMs], [1, 0, 6000]);
  });

  it('counts a bug once when a later run solves it', () => {
    const w = logs();
    const later = 'case-001-20261222191000';
    w.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}], ['2026-12-22T19:00:01Z', 'run.finished', { outcome: 'unsolved' }]]);
    w.log(later, [['2026-12-22T19:10:00Z', 'run.started', {}], ['2026-12-22T19:10:01Z', 'run.finished', { outcome: 'solved' }]]);
    const [night] = saveNights(w.cfg);
    assert.deepStrictEqual([night.solved, night.unsolved, night.failedRuns], [1, 0, 1]);
    assert.strictEqual(nightFile(w.root, '2026-12-22').bugs[0].runId, later);
  });

  it('reads a log whose last line was cut in half, and reports the damage', () => {
    const w = logs();
    w.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}], ['2026-12-22T19:00:01Z', 'step.started', { step: 'intake' }]]);
    appendFileSync(join(w.root, 'runs', `${RUN}.jsonl`), '{"seq":2,"ts":"2026-');
    saveNights(w.cfg);
    const night = nightFile(w.root, '2026-12-22');
    assert.strictEqual(night.runs[0].outcome, 'unfinished');
    assert.match(night.wentWrong.join('\n'), /damaged at line 3/);
  });

  it('keeps saved nights and runs that are not on this computer, and gives the same files twice', () => {
    const w = logs();
    const other = 'case-002-20261222193000';
    w.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}], ['2026-12-22T19:00:01Z', 'run.finished', { outcome: 'solved' }]]);
    w.log(other, [['2026-12-22T19:30:00Z', 'run.started', {}], ['2026-12-22T19:30:01Z', 'run.finished', { outcome: 'solved' }]]);
    w.log('case-003-20261220190000', [['2026-12-20T19:00:00Z', 'run.started', {}], ['2026-12-20T19:00:01Z', 'run.finished', { outcome: 'unsolved' }]]);
    const before = saveNights(w.cfg);
    const text = readFileSync(join(w.root, 'docs', 'data', 'nights', '2026-12-22.json'), 'utf8');
    rmSync(join(w.root, 'runs', `${other}.jsonl`));
    rmSync(join(w.root, 'runs', 'case-003-20261220190000.jsonl'));
    assert.deepStrictEqual(saveNights(w.cfg), before);
    assert.strictEqual(readFileSync(join(w.root, 'docs', 'data', 'nights', '2026-12-22.json'), 'utf8'), text);
  });

  it('works with no runs at all', () => {
    assert.deepStrictEqual(saveNights(logs().cfg), []);
  });
});

describe('nightly saves the night', () => {
  it('writes the solved bug with its evidence and no local paths', async () => {
    const w = await makeWorld();
    const cfg = w.cfg(w.plan([{ patch: w.patch, text: `Fixed in ${JSON.stringify(w.ws)}.` }, { text: 'VERDICT: HOLDS' }]));
    await nightly(cfg);
    const night = onlyNight(w.root);
    assert.deepStrictEqual([night.summary.solved, night.summary.tirionRuns, night.bugs[0].score], [1, 2, 100]);
    assert.match(night.runs[0].evidence.fix.diff, /\+.*input\.trim\(\)/);
    assert.ok(night.runs[0].log.ok);
    assert.ok(!JSON.stringify(night).includes('crew-test-'));
  });

  it('saves the night when the model is unavailable and nightly stops', async () => {
    const w = await makeWorld();
    await assert.rejects(nightly(w.cfg(w.plan([{ exit: 75 }]))), /model unavailable/);
    const night = onlyNight(w.root);
    assert.strictEqual(night.summary.unsolved, 1);
    assert.match(night.wentWrong.join('\n'), /3 retries[\s\S]*model unavailable/);
    assert.match(night.needsYou[0], /tries this bug again/);
  });

  it('goes on when the night can not be saved', async () => {
    const w = await makeWorld();
    writeFileSync(join(w.root, 'docs'), 'a file where the folder should be');
    const cfg = w.cfg(w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]));
    const [result] = await nightly(cfg);
    assert.strictEqual(result.outcome, 'solved');
    const warnings = [];
    assert.strictEqual(trySaveNights(cfg, (m) => warnings.push(m)), false);
    assert.match(warnings[0], /was not saved/);
  });
});

describe('grade in the night file', () => {
  it('keeps pass or fail, and nothing from the answers', () => {
    const w = logs();
    mkdirSync(join(w.root, 'reports'));
    w.log(RUN, [['2026-12-22T19:00:00Z', 'run.started', {}], ['2026-12-22T19:00:01Z', 'run.finished', { outcome: 'solved' }]]);
    writeGrade(w.cfg, { runId: RUN, caseId: 'case-001', hiddenTests: { passed: true, detail: 'secret-detail' }, overlap: { shared: [], wanted: ['src/secret.js'], crew: [] }, timeOfDeath: {}, audit: [{ session: 's', flags: [{ kind: 'k', detail: 'd' }] }], log: { ok: true, lines: 2 } });
    saveNights(w.cfg);
    assert.deepStrictEqual(nightFile(w.root, '2026-12-22').runs[0].grade, { hiddenTestsPassed: true, auditFlags: 1 });
    assert.doesNotMatch(readFileSync(join(w.root, 'runs', RUN, 'grade.json'), 'utf8'), /secret/);
  });
});
