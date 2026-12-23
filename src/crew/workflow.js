// The Omega workflow of one case (recipe 39): one tool step per crew step, a checkpoint
// saved to runs/<run-id>/checkpoints after each one, and resume from the last checkpoint.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry, defineWorkflow, inputStep, outputStep, tool, toolStep } from '@future-agi/omega-core';
import { assertCaseId, assertRunId, isCaseId, workspacePath } from './ids.js';
import { readJson, writeJsonAtomic } from './files.js';
import { appendEvent } from './log.js';
import { recoverWorkspace } from './project.js';
import { trySaveNights } from './nights.js';
import { checkGate, gateTools } from './sonar-gate.js';
import { assertNothingReadable } from './seal.js';
import * as steps from './steps.js';

export function runPaths(root, runId) {
  const dir = join(root, 'runs', runId);
  return { dir, state: join(dir, 'state.json'), log: join(root, 'runs', `${runId}.jsonl`), checkpoint: join(dir, 'checkpoints', 'latest.json'), history: join(dir, 'checkpoints', 'history.jsonl'), tirion: join(dir, 'tirion') };
}

// A run keeps the gate it started with. A checkpoint only fits the steps it was made with, so an old
// run without the gate stays without it, and a gated run stays gated when it is resumed without settings.
const newState = (cfg, runId, caseId) => ({
  runId, caseId, carriedMs: 0, tirionRuns: 0, attempts: [], done: {},
  ...(cfg.gate && { gateTarget: { fork: cfg.gate.fork, project: cfg.gate.project } }),
});

// With the gate there is one more Tirion call, for the findings of SonarQube.
const withGateLimit = (cfg) => ({ ...cfg, limits: { ...cfg.limits, tirionRuns: cfg.limits.tirionRuns + 1 } });

function makeContext(cfg, runId, caseId) {
  const paths = runPaths(cfg.root, runId);
  const state = readJson(paths.state, undefined) ?? newState(cfg, runId, caseId);
  let sessionStart = cfg.now();
  const ctx = {
    cfg: state.gateTarget ? withGateLimit(cfg) : cfg,
    gate: state.gateTarget && gateTools(cfg, state.gateTarget),
    runId,
    paths,
    state,
    ws: workspacePath(cfg.workspaceRoot, state.caseId),
    log: (event, data) => appendEvent(paths.log, event, data, () => new Date(cfg.now())),
    elapsedMs: () => state.carriedMs + (cfg.now() - sessionStart),
    save() {
      state.carriedMs = ctx.elapsedMs();
      sessionStart = cfg.now();
      writeJsonAtomic(paths.state, state);
    },
  };
  return ctx;
}

// The work of each workflow step. A step that already finished is not run again.
function stepTable(state) {
  const table = [
    ['intake', steps.intake],
    ['reproduce', steps.reproduce],
    ['bisect', steps.timeOfDeath],
  ];
  for (let n = 1; n <= steps.MAX_ATTEMPTS; n++) {
    table.push([`treat-${n}`, (ctx) => steps.treat(ctx, n)], [`verify-${n}`, (ctx) => steps.verify(ctx, n)]);
  }
  // Before the second opinion, so that it always sees the final code.
  if (state.gateTarget) {
    table.push(
      ['gate-1', (ctx) => checkGate(ctx, 1)],
      ['gate-fix', steps.gateFix],
      ['gate-2', (ctx) => (ctx.state.gateFix?.result === 'APPLIED' ? checkGate(ctx, 2) : { skipped: 'no new code to check' })],
    );
  }
  table.push(['second-opinion', steps.secondOpinion], ['report', steps.report]);
  return table;
}

// These steps work on a fix that passed its tests: the case is "solved" by then.
const AFTER_FIX = new Set(['gate-1', 'gate-fix', 'gate-2', 'second-opinion']);

async function runStep(ctx, name, work) {
  const { state } = ctx;
  const needsOpenCase = name !== 'report' && name !== 'intake';
  if (state.done[name]) return { skipped: 'already done' };
  if (needsOpenCase && state.outcome && !(AFTER_FIX.has(name) && state.outcome === 'solved')) return { skipped: `case ended: ${state.outcome}` };
  if (AFTER_FIX.has(name) && !state.fix) return { skipped: 'no fix to check' };
  const started = ctx.cfg.now();
  ctx.log('step.started', { step: name });
  // Still there on resume only when the process was killed inside this step.
  state.running = { step: name, tirionRuns: state.tirionRuns };
  ctx.save();
  try {
    recoverWorkspace(ctx.ws);
    const summary = await work(ctx);
    state.done[name] = true;
    delete state.running;
    ctx.save();
    ctx.log('step.finished', { step: name, ms: ctx.cfg.now() - started, summary });
    return summary ?? {};
  } catch (error) {
    ctx.lastError = `${name}: ${error?.message ?? error}`;
    delete state.running; // a failed step is not a killed one: its Tirion calls stay counted
    ctx.log('step.failed', { step: name, error: ctx.lastError });
    throw error;
  }
}

export function buildWorkflow(ctx) {
  const registry = new ToolRegistry();
  const nodes = [inputStep()];
  for (const [name, work] of stepTable(ctx.state)) {
    registry.register(tool({ name, description: `Crew step ${name}.`, inputSchema: { runId: 'string' }, execute: () => runStep(ctx, name, work) }));
    nodes.push(toolStep(name, name, { arguments: { runId: '{{input.runId}}' } }));
  }
  nodes.push(outputStep('final', { inputFrom: 'nodes.report.content' }));
  const workflow = defineWorkflow({ id: 'bug-autopsy', name: 'Bug autopsy', steps: nodes }).workflow;
  return { workflow, registry };
}

// The runner awaits onEvent, so each checkpoint is on disk before the next step starts.
function checkpointSaver(paths) {
  return (event) => {
    if (event.kind !== 'workflow.checkpointed') return;
    writeJsonAtomic(paths.checkpoint, { workflowRunId: event.workflowRunId, checkpoint: event.checkpoint });
    appendEvent(paths.history, 'checkpoint', { phase: event.checkpoint.phase, superstep: event.checkpoint.superstep, next: event.checkpoint.nextNodeIds });
  };
}

// "<prefix>-YYYYMMDDHHMMSS". Two ids in the same second would share their files, so a taken one moves on.
export function stampedId(prefix, now, taken) {
  for (let at = now; ; at += 1000) {
    const id = `${prefix}-${new Date(at).toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
    if (!taken(id)) return id;
  }
}

function newRunId(cfg, caseId) {
  return stampedId(caseId, cfg.now(), (id) => existsSync(runPaths(cfg.root, id).dir) || existsSync(runPaths(cfg.root, id).log));
}

// A step that was killed never finished, so its Tirion calls are NOT counted: the step runs
// again with the same budget as before. (Otherwise one kill during a treat would use up the
// call that the second opinion needs.) The interrupted calls are logged.
function forgetInterrupted(ctx) {
  const { state } = ctx;
  const { running } = state;
  if (!running) return;
  const calls = state.tirionRuns - running.tirionRuns;
  if (calls > 0) {
    ctx.log('attempt.interrupted', { step: running.step, tirionRunsNotCounted: calls });
    state.tirionRuns = running.tirionRuns;
    state.permissions = state.permissions?.filter((p) => p.run <= running.tirionRuns);
  }
  delete state.running;
}

// Where the report of a run goes. A re-check keeps the report of the run that solved the case.
export function reportName(state) {
  if (state.round !== 'recheck') return `${state.caseId}.md`;
  return state.pass === undefined ? `${state.caseId}-recheck.md` : `${state.caseId}-recheck-${state.pass}.md`;
}

// True when a run's log does not end with the end of the run: its process was killed.
export function wasInterrupted(root, runId) {
  const path = runPaths(root, runId).log;
  if (!existsSync(path)) return true;
  const lines = readFileSync(path, 'utf8').split('\n').slice(0, -1).filter(Boolean);
  return !/"event":"run\.(finished|failed)"/.test(lines.at(-1) ?? '');
}

// Run a case, or resume it from its last checkpoint. Never throws for a failed step: the state says what happened.
// second: { previousRunId, notes, round, pass } marks a new run as the second try of the shift,
// or with round 'recheck' as pass number `pass` of the re-check of a solved case (never with notes).
export async function runCase(cfg, { caseId, resume, second }) {
  assertCaseId(caseId);
  if (resume !== undefined) assertRunId(resume);
  if (!cfg.allowReadable) assertNothingReadable(cfg.root);
  const runId = resume ?? newRunId(cfg, caseId);
  const ctx = makeContext(cfg, runId, caseId);
  if (!resume && second) {
    Object.assign(ctx.state, { round: second.round ?? 2, previousRunId: second.previousRunId, previousNotes: second.notes });
    if (second.pass !== undefined) ctx.state.pass = second.pass;
  }
  const saved = resume ? readJson(ctx.paths.checkpoint, undefined) : undefined;
  // Saved before the first log line: a run that has a log can always be resumed.
  ctx.save();
  ctx.log(resume ? 'run.resumed' : 'run.started', { runId, caseId: ctx.state.caseId, fromSuperstep: saved?.checkpoint.superstep ?? null });
  if (ctx.state.finished) {
    // Killed between writing the report and closing the log.
    if (resume && wasInterrupted(cfg.root, runId)) ctx.log('run.finished', { outcome: ctx.state.outcome });
    return ctx.state;
  }
  forgetInterrupted(ctx);
  delete ctx.state.error;
  ctx.save();
  const { workflow, registry } = buildWorkflow(ctx);
  const runtime = new OmegaRuntime({ tools: registry, providers: new ProviderRegistry() });
  const runner = new AgentWorkflowRunner({ runtime, journal: false, onEvent: checkpointSaver(ctx.paths) });
  const input = { input: { runId, caseId: ctx.state.caseId } };
  try {
    const out = saved ? await runner.resume(workflow, input, { checkpoint: saved.checkpoint }) : await runner.run(workflow, input);
    if (out.status !== 'succeeded') throw new Error(ctx.lastError ?? `workflow ${out.status}: ${out.error?.message ?? ''}`);
    ctx.log('run.finished', { outcome: ctx.state.outcome });
  } catch (error) {
    ctx.state.error = ctx.lastError ?? String(error?.message ?? error);
    ctx.log('run.failed', { error: ctx.state.error });
    ctx.save();
  }
  return ctx.state;
}

// A damaged state file must not stop the work on every other case.
function readableState(path) {
  try {
    return readJson(path, undefined);
  } catch (error) {
    console.error(`skipping ${path}: ${error.message}`);
    return undefined;
  }
}

export function caseIds(root) {
  const casesDir = join(root, 'cases');
  return readdirSync(casesDir).filter((id) => isCaseId(id) && existsSync(join(casesDir, id, 'case.json'))).sort();
}

// Runs of a case, newest first, with their state.
export function runsOfCase(root, caseId) {
  const dir = join(root, 'runs');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => readableState(join(dir, name, 'state.json')))
    .filter((s) => s?.caseId === caseId)
    .sort((a, b) => b.runId.localeCompare(a.runId));
}

// A run that ended because the model was down says nothing about the bug: the case is still open.
const isFinal = (run) => run.finished && run.reason !== steps.MODEL_UNAVAILABLE;

// Nightly: every case that is not finished yet. An unfinished run is resumed, else a new one starts.
// The night's report is saved after every case, so a crash later in the night loses nothing.
export async function nightly(cfg) {
  const ids = caseIds(cfg.root);
  const results = [];
  for (const caseId of ids) {
    const runs = runsOfCase(cfg.root, caseId);
    if (runs.some(isFinal)) {
      results.push({ caseId, skipped: 'already finished' });
      continue;
    }
    const state = await runCase(cfg, { caseId, resume: runs[0]?.finished ? undefined : runs[0]?.runId });
    trySaveNights(cfg);
    results.push({ caseId, runId: state.runId, outcome: state.outcome, error: state.error });
    if (state.reason === steps.MODEL_UNAVAILABLE) {
      const error = new Error(`model unavailable (case ${caseId}, run ${state.runId}): the provider failed after all retries; stopping the nightly run with ${ids.length - results.length} case(s) not started. Check Tirion's provider/sign-in, then run nightly again.`);
      error.results = results;
      throw error;
    }
  }
  return results;
}
