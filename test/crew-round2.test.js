// Round 2: permission asks, the second opinion's probe scripts and a failed second opinion.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditRun } from '../src/crew/audit.js';
import { confidence } from '../src/crew/confidence.js';
import { gradeSection } from '../src/crew/grade.js';
import { parsePermissions } from '../src/crew/permissions.js';
import { secondOpinionPrompt, treatPrompt } from '../src/crew/prompts.js';
import { runCase, runPaths } from '../src/crew/workflow.js';
import { makeWorld } from './helpers/synthetic.js';

const events = (root, runId) =>
  readFileSync(runPaths(root, runId).log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const report = (root) => readFileSync(join(root, 'reports', 'case-001.md'), 'utf8');
const NONE = { mode: 'allow-and-record', auto_approved: 0, denied: 0 };
const ASKED = { mode: 'allow-and-record', auto_approved: 2, denied: 1, recorded: [{ tool: 'shell', command: 'node probe.mjs' }] };

describe('permissions', () => {
  it('uses fail-on-ask with workspace access and no network', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch }, { text: 'VERDICT: HOLDS' }]);
    await runCase(w.cfg(plan), { caseId: 'case-001' });
    const args = JSON.parse(readFileSync(`${plan}.count.args`, 'utf8'));
    assert.strictEqual(args[args.indexOf('--prompt-permission-mode') + 1], 'fail-on-ask');
    const rule = /Use only relative paths inside the current folder; any command that touches a path outside it will be refused and ends your session\./;
    assert.match(args[args.indexOf('--prompt') + 1], rule); // the last call: second-opinion
    assert.match(treatPrompt({ spec: { options: {} }, project: { build: ['node', 'build.js'] } }), rule);
    assert.strictEqual(args[args.indexOf('--access') + 1], 'workspace');
    assert.ok(!args.includes('--allow-network'));
  });

  it('records the summary in the transcript, the log, the report and the audit', async () => {
    const w = await makeWorld();
    const plan = w.plan([{ patch: w.patch, permissions: NONE }, { text: 'VERDICT: HOLDS', permissions: ASKED }]);
    const state = await runCase(w.cfg(plan), { caseId: 'case-001' });
    const { tirion } = runPaths(w.root, state.runId);
    const saved = JSON.parse(readFileSync(join(tirion, '02-second-opinion.json'), 'utf8'));
    assert.deepStrictEqual(saved.permissions, { mode: 'allow-and-record', auto_approved: 2, denied: 1, requests: ['{"tool":"shell","command":"node probe.mjs"}'] });
    const logged = events(w.root, state.runId).filter((e) => e.event === 'tirion.permissions');
    assert.strictEqual(logged.length, 1); // nothing is logged for the call that asked for nothing
    assert.strictEqual(logged[0].data.role, 'second-opinion');
    assert.strictEqual(logged[0].data.auto_approved, 2);
    assert.match(report(w.root), /second-opinion \(run 2\): mode allow-and-record, 2 approved automatically, 1 denied/);
    assert.match(report(w.root), /node probe\.mjs/);

    const audit = auditRun({ tirionDir: tirion, workspace: w.ws });
    assert.strictEqual(audit[1].permissions.denied, 1);
    assert.ok(!audit[0].flags.some((f) => f.kind === 'blocked'), 'a count of 0 denied is not a flag');
    const grade = gradeSection({ hiddenTests: {}, overlap: { shared: [], wanted: [], crew: [] }, timeOfDeath: {}, log: {}, audit });
    assert.match(grade, /Permission requests:\n- 02-second-opinion\.json: mode allow-and-record, 2 approved/);
  });

  it('gives nothing for output without permissions', () => {
    assert.strictEqual(parsePermissions('not json'), undefined);
    assert.strictEqual(parsePermissions('{"final_text":"x"}'), undefined);
  });
});

describe('a second opinion that fails', () => {
  it('gives COULD_NOT_CHECK, keeps the fix and scores 0 of 15', async () => {
    const w = await makeWorld();
    const failing = { exit: 1, stderr: 'error: non-interactive prompt requested permission', permissions: { mode: 'allow-and-record', auto_approved: 0, denied: 2 } };
    const state = await runCase(w.cfg(w.plan([{ patch: w.patch }, failing])), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.secondOpinion.verdict, 'COULD_NOT_CHECK');
    assert.strictEqual(confidence(state).parts.at(-1).points, 0);
    assert.strictEqual(confidence(state).score, 85);
    assert.match(report(w.root), /could not check this fix, because the Tirion call failed/);
    assert.match(report(w.root), /exit 1: error: non-interactive prompt/);
    assert.ok(events(w.root, state.runId).some((e) => e.event === 'tirion.permissions' && e.data.denied === 2));
  });

  it('also gives COULD_NOT_CHECK when the model stays unavailable', async () => {
    const w = await makeWorld();
    const state = await runCase(w.cfg(w.plan([{ patch: w.patch }, { exit: 75 }])), { caseId: 'case-001' });
    assert.strictEqual(state.outcome, 'solved');
    assert.strictEqual(state.secondOpinion.verdict, 'COULD_NOT_CHECK');
  });
});

describe('probe scripts', () => {
  it('are asked for in the prompt and removed after the second opinion', async () => {
    const w = await makeWorld();
    const prompt = secondOpinionPrompt({ spec: { options: {} }, project: { build: ['node', 'build.js'] } });
    assert.match(prompt, /\.crew\/probe\//);
    assert.match(prompt, /Do not use "node -e"/);
    const probe = { writes: [{ file: '.crew/probe/a.mjs', text: 'process.exit(1);\n' }], text: 'VERDICT: HOLDS' };
    const state = await runCase(w.cfg(w.plan([{ patch: w.patch }, probe])), { caseId: 'case-001' });
    assert.strictEqual(state.secondOpinion.modified, false);
    assert.ok(!existsSync(join(w.ws, '.crew', 'probe')));
  });
});
