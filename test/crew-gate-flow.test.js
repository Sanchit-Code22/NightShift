import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyEvidence } from '../scripts/verify.js';
import { verifyLog } from '../src/crew/log.js';
import { saveNights } from '../src/crew/nights.js';
import { runCase, runPaths } from '../src/crew/workflow.js';
import { git } from '../src/util.js';
import { fakeGate, makeFork } from './helpers/fake-gate.js';
import { makeWorld } from './helpers/synthetic.js';

const TIDY = { replaces: [{ file: 'src/marked.js', from: 'input.trim()', to: 'String(input).trim()' }], text: 'Used String().' };
const HOLDS = { text: 'VERDICT: HOLDS' };

async function gatedRun(calls, options) {
  const w = await makeWorld();
  const fake = fakeGate(makeFork(w), options);
  const plan = w.plan([{ patch: w.patch, text: 'The parse function upper-cased input.' }, ...calls]);
  const cfg = { ...w.cfg(plan), gate: fake.gate, timeZone: 'UTC' };
  const state = await runCase(cfg, { caseId: 'case-001' });
  assert.strictEqual(state.error, undefined);
  const log = runPaths(w.root, state.runId).log;
  assert.ok(verifyLog(log).ok);
  const events = readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const checked = verifyEvidence({ root: w.root, workspaces: w.workspaceRoot });
  assert.deepStrictEqual(checked.problems, []);
  saveNights(cfg);
  const [{ file }] = JSON.parse(readFileSync(join(w.root, 'docs', 'data', 'nights.json'), 'utf8')).nights;
  return {
    w, fake, state, events, checked,
    prompts: readFileSync(`${plan}.count`, 'utf8').trim().split('\n'),
    envNames: JSON.parse(readFileSync(`${plan}.count.names`, 'utf8')),
    night: JSON.parse(readFileSync(join(w.root, 'docs', 'data', file), 'utf8')),
    report: readFileSync(join(w.root, 'reports', 'case-001.md'), 'utf8'),
    names: events.map((e) => e.event).filter((n) => n.startsWith('gate.')),
  };
}

describe('a crew run with the SonarQube gate', () => {
  it('passes the first time: one pull request, no extra Tirion call, the same score', async () => {
    process.env.GH_TOKEN = 'gho_flow_test';
    try {
      const r = await gatedRun([HOLDS]);
      assert.deepStrictEqual([r.state.outcome, r.state.gate.status, r.state.tirionRuns], ['solved', 'PASSED', 2]);
      assert.deepStrictEqual(r.names, ['gate.published', 'gate.result']);
      assert.deepStrictEqual(r.prompts, ['ROLE: treat', 'ROLE: second-opinion']);
      assert.match(r.report, /Confidence: \*\*100 \/ 100\*\*[\s\S]*## SonarQube gate\nResult: \*\*PASSED\*\*/);
      assert.match(r.night.needsYou[0], /ready for a person to merge\. https:\/\/github\.com\/crew\/marked\/pull\/1/);
      assert.deepStrictEqual(r.checked.cases[0].gate, { status: 'PASSED', prUrl: 'https://github.com/crew/marked/pull/1' });
      assert.ok(!r.envNames.includes('GH_TOKEN'), 'the login never reaches Tirion');
      assert.ok(!JSON.stringify([r.events, r.state, r.report, r.night]).includes('gho_flow_test'));
    } finally {
      delete process.env.GH_TOKEN;
    }
  });

  it('fails, goes back to Tirion once, and passes: same pull request, same score', async () => {
    const r = await gatedRun([TIDY, HOLDS], { results: ['failure', 'success'] });
    const { state } = r;
    assert.deepStrictEqual([state.outcome, state.gate.status, state.gateFix.result, state.tirionRuns, state.attempts.length], ['solved', 'PASSED', 'APPLIED', 3, 1]);
    assert.deepStrictEqual(r.prompts, ['ROLE: treat', 'ROLE: gate-fix', 'ROLE: second-opinion']);
    assert.deepStrictEqual(r.names, ['gate.published', 'gate.result', 'gate.fix_requested', 'gate.published', 'gate.result']);
    assert.strictEqual(state.fix.commit, state.gateFix.commit);
    assert.strictEqual(r.fake.prs().length, 1);
    assert.strictEqual(r.fake.branch(`crew/${state.runId}`), state.gate.sha);
    assert.match(git(r.fake.gate.url, ['show', `${state.gate.sha}:src/marked.js`]), /String\(input\)/);
    assert.strictEqual(git(r.w.ws, ['rev-parse', 'HEAD']).trim(), state.fix.commit, 'the second opinion saw the final code');
    assert.match(r.report, /Confidence: \*\*100 \/ 100\*\*/);
    assert.match(r.report, /First check: FAILED\.\n- `src\/marked\.js:3[\s\S]*passed the repro test and all existing tests again/);
    assert.strictEqual(r.checked.cases[0].fixStatus, 'found');
  });

  it('fails twice: the fix is kept, and it is not ready to merge', async () => {
    const r = await gatedRun([TIDY, HOLDS], { results: ['failure'] });
    assert.deepStrictEqual([r.state.outcome, r.state.gate.status, r.state.gateFix.result, r.state.tirionRuns], ['solved', 'FAILED', 'APPLIED', 3]);
    assert.strictEqual(r.fake.prs().length, 1);
    assert.match(r.night.needsYou[0], /do not merge it yet/);
    assert.match(r.night.wentWrong.join('\n'), /SonarQube did not accept the fix/);
  });

  it('keeps the earlier fix when the change for SonarQube breaks the tests', async () => {
    const broken = { replaces: [{ file: 'src/marked.js', from: 'input.trim()', to: "'broken'" }] };
    const r = await gatedRun([broken, HOLDS], { results: ['failure', 'success'] });
    const { state } = r;
    assert.deepStrictEqual([state.outcome, state.gate.status, state.gateFix.result], ['solved', 'FAILED', 'BROKE_TESTS']);
    assert.strictEqual(state.fix.commit, state.attempts[0].commit);
    assert.strictEqual(git(r.w.ws, ['rev-parse', state.fix.branch]).trim(), state.fix.commit);
    assert.strictEqual(r.names.filter((n) => n === 'gate.published').length, 1, 'the broken code is never published');
    assert.match(r.report, /the earlier, tested fix was kept/);
  });
});
