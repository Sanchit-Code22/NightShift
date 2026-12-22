// The Omega workflow of one case (recipe 39): one tool step per crew step, a checkpoint
// saved to runs/<run-id>/checkpoints after each one, and resume from the last checkpoint.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry, defineWorkflow, inputStep, outputStep, tool, toolStep } from '@future-agi/omega-core';
import { assertCaseId, assertRunId, isCaseId, workspacePath } from './ids.js';
import { readJson, writeJsonAtomic } from './files.js';
import { appendEvent } from './log.js';
import { trySaveNights } from './nights.js';
import { assertNothingReadable } from './seal.js';
import * as steps from './steps.js';

export function runPaths(root, runId) {
  const dir = join(root, 'runs', runId);
  return { dir, state: join(dir, 'state.json'), log: join(root, 'runs', `${runId}.jsonl`), checkpoint: join(dir, 'checkpoints', 'latest.json'), history: join(dir, 'checkpoints', 'history.jsonl'), tirion: join(dir, 'tirion') };
}

const newState = (runId, caseId) => ({ runId, caseId, carriedMs: 0, tirionRuns: 0, attempts: [], done: {} });

function makeContext(cfg, runId, caseId) {
  const paths = runPaths(cfg.root, runId);
  const state = readJson(paths.state, undefined) ?? newState(runId, caseId);
  let sessionStart = cfg.now();
  const ctx = {
    cfg,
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
function stepTable() {
  const table = [
    ['intake', steps.intake],
    ['reproduce', steps.reproduce],
    ['bisect', steps.timeOfDeath],
  ];
  for (let n = 1; n <= steps.MAX_ATTEMPTS; n++) {
    table.push([`treat-${n}`, (ctx) => steps.treat(ctx, n)], [`verify-${n}`, (ctx) => steps.verify(ctx, n)]);
  }
  table.push(['second-opinion', steps.secondOpinion], ['report', steps.report]);
  return table;
}

async function runStep(ctx, name, work) {
  const { state } = ctx;
  const needsOpenCase = name !== 'report' && name !== 'intake';
  if (state.done[name]) return { skipped: 'already done' };
  if (needsOpenCase && state.outcome && !(name === 'second-opinion' && state.outcome === 'solved')) return { skipped: `case ended: ${state.outcome}` };
  if (name === 'second-opinion' && !state.fix) return { skipped: 'no fix to check' };
  const started = ctx.cfg.now();
  ctx.log('step.started', { step: name });
  try {
    const summary = await work(ctx);
    state.done[name] = true;
    ctx.save();
    ctx.log('step.finished', { step: name, ms: ctx.cfg.now() - started, summary });
    return summary ?? {};
  } catch (error) {
    ctx.lastError = `${name}: ${error?.message ?? error}`;
    ctx.log('step.failed', { step: name, error: ctx.lastError });
    throw error;
  }
}

export function buildWorkflow(ctx) {
  const registry = new ToolRegistry();
  const nodes = [inputStep()];
  for (const [name, work] of stepTable()) {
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

// Run a case, or resume it from its last checkpoint. Never throws for a failed step: the state says what happened.
// second: { previousRunId, notes } marks a new run as the second try of the shift.
export async function runCase(cfg, { caseId, resume, second }) {
  assertCaseId(caseId);
  if (resume !== undefined) assertRunId(resume);
  if (!cfg.allowReadable) assertNothingReadable(cfg.root);
  const runId = resume ?? newRunId(cfg, caseId);
  const ctx = makeContext(cfg, runId, caseId);
  if (!resume && second) Object.assign(ctx.state, { round: 2, previousRunId: second.previousRunId, previousNotes: second.notes });
  const saved = resume ? readJson(ctx.paths.checkpoint, undefined) : undefined;
  ctx.log(resume ? 'run.resumed' : 'run.started', { runId, caseId: ctx.state.caseId, fromSuperstep: saved?.checkpoint.superstep ?? null });
  ctx.save();
  if (ctx.state.finished) return ctx.state;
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
