// "crew gate <run-id>": the SonarQube gate for a solved run from before the gate, or one that could not
// be checked in the night. It only checks: the log and the state of the finished run never change.
// "crew gate restore": put the main branch of the fork back to the newest base commit.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { run } from '../util.js';
import { readJson, writeFileAtomic } from './files.js';
import { gateOf, gateSection, withGateSection } from './gate-result.js';
import { gateLogId, isRunId, workspacePath } from './ids.js';
import { appendEvent } from './log.js';
import { checkGate, gateTools, pushMain, withTempRepo } from './sonar-gate.js';
import { reportName, runPaths } from './workflow.js';

const hasCommits = (ws, commits) => {
  if (!existsSync(join(ws, '.git'))) return false;
  const found = run('git', ['cat-file', '--batch-check'], { cwd: ws, input: `${commits.join('\n')}\n` });
  return found.code === 0 && !/ (missing|ambiguous)$/m.test(found.stdout);
};

function needSettings(cfg) {
  if (!cfg.gate) throw new Error('the gate is off: give --gate-fork=OWNER/REPO and --gate-project=KEY');
}

// Only the report of this very run gets the section: a later run of the case has its own report.
function updateReport(cfg, state) {
  const path = join(cfg.root, 'reports', reportName(state));
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (text.includes(`\nRun: ${state.runId}\n`)) writeFileAtomic(path, withGateSection(text, gateSection(state, gateOf(cfg.root, state))));
}

export async function gateRun(cfg, runId) {
  needSettings(cfg);
  const state = readJson(runPaths(cfg.root, runId).state, undefined);
  if (!state) throw new Error(`no run ${runId}`);
  if (!state.finished || state.outcome !== 'solved' || !state.fix) throw new Error(`${runId} is not a finished, solved run`);
  const before = gateOf(cfg.root, state);
  if (before && before.status !== 'NOT_CHECKED') throw new Error(`${runId} already has a gate result: ${before.status} ${before.prUrl ?? ''}`);
  const ws = workspacePath(cfg.workspaceRoot, state.caseId);
  if (!hasCommits(ws, [state.baseCommit, state.fix.commit])) throw new Error(`the fix commit ${state.fix.commit} is not on this computer (${ws})`);
  const path = join(cfg.root, 'runs', `${gateLogId(runId)}.jsonl`);
  const started = cfg.now();
  const ctx = {
    cfg,
    runId,
    ws,
    state: structuredClone(state), // a copy: the state of the finished run is never written
    gate: gateTools(cfg, { fork: cfg.gate.fork, project: cfg.gate.project }),
    log: (event, data) => appendEvent(path, event, data, () => new Date(cfg.now())),
    elapsedMs: () => cfg.now() - started,
  };
  ctx.log('gate.started', { runId, caseId: state.caseId, fixCommit: state.fix.commit });
  await checkGate(ctx, 'later');
  updateReport(cfg, state);
  return { runId, ...ctx.state.gate };
}

// Every run that went through the gate on this fork, with its base commit.
function gatedRuns(cfg) {
  const dir = join(cfg.root, 'runs');
  const names = existsSync(dir) ? readdirSync(dir).filter(isRunId) : [];
  const onFork = `https://github.com/${cfg.gate.fork}/`.toLowerCase(); // GitHub ignores case in names
  return names
    .map((id) => readJson(runPaths(cfg.root, id).state, undefined))
    .filter((s) => s?.baseCommit && gateOf(cfg.root, s)?.prUrl?.toLowerCase().startsWith(onFork));
}

// While cases run, main points at an old commit, and the pull requests of newer cases show too many
// changes. At the newest base commit every pull request shows only its own fix.
export async function restoreMain(cfg) {
  needSettings(cfg);
  const runs = gatedRuns(cfg);
  if (runs.length === 0) throw new Error(`no run has a pull request on ${cfg.gate.fork} yet`);
  const bases = [...new Set(runs.map((s) => s.baseCommit))];
  // A workspace holds its base commit and everything older: the newest one knows all the others.
  const newest = runs.find((s) => hasCommits(workspacePath(cfg.workspaceRoot, s.caseId), bases));
  if (!newest) throw new Error('no workspace on this computer holds the base commits of all pull requests');
  const gate = gateTools(cfg, { fork: cfg.gate.fork, project: cfg.gate.project });
  return withTempRepo(workspacePath(cfg.workspaceRoot, newest.caseId), (dir) => ({ commit: newest.baseCommit, ...pushMain(dir, gate, newest.baseCommit) }));
}
