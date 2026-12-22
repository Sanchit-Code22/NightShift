// The steps of the crew. Each step is a function (ctx) => short summary object.
// Every step is safe to repeat: it first puts the workspace back in a known state.
//
// ctx: { cfg, runId, paths, state, ws, log(event, data), save(), elapsedMs() }
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../util.js';
import { findTimeOfDeath } from './bisect.js';
import { tail, writeFileAtomic } from './files.js';
import { findingLines } from './gate-result.js';
import { anyRequests, mergePermissions, parsePermissions } from './permissions.js';
import { gateFixPrompt, secondOpinionPrompt, treatPrompt } from './prompts.js';
import { checkoutClean, cleanTree, removeProbe, reproOnce, runExisting, writeRepro } from './project.js';
import { buildReport, fixDiff } from './report.js';
import { RESERVE_MS } from './sonar-gate.js';
import { callTirion } from './tirion.js';
import { reportName } from './workflow.js';

export const MAX_ATTEMPTS = 3; // the first fix and 2 retries
export const MODEL_UNAVAILABLE = 'model unavailable';

function end(ctx, outcome, reason) {
  ctx.state.outcome = outcome;
  ctx.state.reason = reason;
  ctx.log('case.ended', { outcome, reason });
}

// The reason a new Tirion call is not allowed, or undefined.
export function limitReached(ctx) {
  const { wallMs, tirionRuns } = ctx.cfg.limits;
  if (ctx.elapsedMs() >= wallMs) return `wall clock limit of ${Math.round(wallMs / 60000)} minutes reached`;
  if (ctx.state.tirionRuns >= tirionRuns) return `limit of ${tirionRuns} Tirion runs reached`;
  return undefined;
}

// The text of Tirion's reply (the "final_text" of result-json, else the raw output).
function fullReply(stdout) {
  try {
    const parsed = JSON.parse(stdout.trim());
    return String(parsed.final_text ?? parsed.result ?? parsed.message ?? stdout);
  } catch {
    return stdout;
  }
}

export function replyText(stdout) {
  const text = fullReply(stdout);
  return text === stdout ? tail(stdout, 2000) : text.slice(0, 2000);
}

// Exit code 75 means "provider connection lost; running it again is safe". Exit 1 with
// "provider stream failed" is the same problem. A provider/setup failure ("plan is unavailable",
// "no provider is configured") is not a bug in the fix: it is treated the same way. Nothing else is retried.
export function connectionLost(result) {
  if (result.exitCode === 75) return true;
  return result.exitCode === 1 && /provider stream failed|plan is unavailable|no provider is configured/i.test(`${result.stdout}\n${result.stderr}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One call; what Tirion approved or denied is logged and added to seen.
async function callOnce(ctx, role, prompt, seen) {
  const result = await callTirion(ctx.cfg, { prompt, workspace: ctx.ws, timeoutSecs: ctx.cfg.limits.tirionTimeoutSecs });
  const permissions = parsePermissions(result.stdout);
  if (permissions) {
    seen.push(permissions);
    if (anyRequests(permissions)) ctx.log('tirion.permissions', { role, run: ctx.state.tirionRuns, ...permissions });
  }
  return result;
}

// Call Tirion; after a lost connection wait and call again (these retries are not counted as Tirion runs).
async function callWithRetries(ctx, role, prompt, seen) {
  const waits = ctx.cfg.limits.retryWaitsMs ?? [];
  let result = await callOnce(ctx, role, prompt, seen);
  for (let retry = 1; retry <= waits.length && connectionLost(result); retry++) {
    ctx.log('tirion.retry', { role, retry, waitMs: waits[retry - 1], exitCode: result.exitCode, error: tail(result.stderr || result.stdout, 200) });
    await sleep(waits[retry - 1]);
    result = await callOnce(ctx, role, prompt, seen);
  }
  return result;
}

// Check the limits, count the run before it starts, call Tirion and keep the transcript.
async function askTirion(ctx, role, prompt) {
  const reason = limitReached(ctx);
  if (reason) return { reason };
  const { state } = ctx;
  state.tirionRuns += 1;
  ctx.save();
  ctx.log('tirion.started', { role, run: state.tirionRuns });
  const seen = [];
  const result = await callWithRetries(ctx, role, prompt, seen);
  const permissions = mergePermissions(seen);
  if (permissions) {
    state.permissions ??= [];
    state.permissions.push({ role, run: state.tirionRuns, ...permissions });
    ctx.save();
  }
  const name = `${String(state.tirionRuns).padStart(2, '0')}-${role}.json`;
  mkdirSync(ctx.paths.tirion, { recursive: true });
  writeFileAtomic(join(ctx.paths.tirion, name), JSON.stringify({ role, ...result, permissions }, null, 2));
  ctx.log('tirion.finished', { role, run: state.tirionRuns, status: result.status, exitCode: result.exitCode, timedOut: result.timedOut });
  if (connectionLost(result)) return { reason: MODEL_UNAVAILABLE, result };
  return { result };
}

export function intake(ctx) {
  const { cfg, state } = ctx;
  const spec = JSON.parse(readFileSync(join(cfg.root, 'cases', state.caseId, 'case.json'), 'utf8'));
  for (const key of ['input', 'expectedOutput', 'options', 'comparison']) {
    if (spec[key] === undefined) throw new Error(`case.json has no "${key}"`);
  }
  if (!existsSync(join(ctx.ws, '.git'))) throw new Error(`workspace ${ctx.ws} is not a git repository`);
  if (!existsSync(join(ctx.ws, 'node_modules'))) throw new Error(`no node_modules in ${ctx.ws}: run "prepare" before the run`);
  checkoutClean(ctx.ws, cfg.baseBranch);
  state.case = spec;
  state.baseCommit = git(ctx.ws, ['rev-parse', 'HEAD']).trim();
  return { case: spec.id, baseCommit: state.baseCommit };
}

export function reproduce(ctx) {
  const { state, cfg } = ctx;
  checkoutClean(ctx.ws, state.baseCommit);
  const { code, output } = reproOnce(cfg.project, ctx.ws, state.case);
  state.reproOutput = output;
  if (code === 1) {
    state.reproduced = true;
    return { reproduced: true };
  }
  const why = code === 0 ? 'the repro test already passes on the unfixed code, so the bug is not reproduced' : `the repro test could not run: ${output}`;
  end(ctx, 'stopped', why);
  return { reproduced: false, reason: why };
}

export function timeOfDeath(ctx) {
  const { state, cfg } = ctx;
  state.timeOfDeath = findTimeOfDeath({ project: cfg.project, ws: ctx.ws, spec: state.case, base: state.baseCommit, capMs: cfg.limits.bisectMs });
  const { probes, ...found } = state.timeOfDeath;
  ctx.log('bisect.result', { ...found, probes: probes?.length ?? 0 });
  return found;
}

// Tirion works on the crew's branch, from the commit "start", and the result is a commit.
// A repeat resets the branch to the start first. Returns { commit, branch, result } or { reason }.
async function workOnBranch(ctx, { role, start, prompt, message }) {
  const { state, cfg } = ctx;
  const branch = `crew/${ctx.runId}`;
  git(ctx.ws, ['checkout', '-q', '-f', '-B', branch, start]);
  cleanTree(ctx.ws);
  writeRepro(ctx.ws, cfg.project, state.case);
  const asked = await askTirion(ctx, role, prompt);
  if (asked.reason) return { reason: asked.reason };
  git(ctx.ws, ['add', '-A']);
  git(ctx.ws, ['-c', 'user.name=crew', '-c', 'user.email=crew@localhost', 'commit', '-q', '--allow-empty', '-m', message]);
  return { commit: git(ctx.ws, ['rev-parse', 'HEAD']).trim(), branch, result: asked.result };
}

const filesBetween = (ws, from, to) => git(ws, ['diff', '--name-only', from, to, '--', '.', ':!.crew']).split('\n').filter(Boolean);

// Each attempt is a commit on top of the one before.
export async function treat(ctx, attempt) {
  const { state, cfg } = ctx;
  state.attempts ??= [];
  const start = attempt === 1 ? state.baseCommit : state.attempts[attempt - 2].commit;
  const prompt = treatPrompt({ spec: state.case, project: cfg.project, timeOfDeath: state.timeOfDeath, feedback: state.feedback, notes: state.previousNotes });
  const made = await workOnBranch(ctx, { role: 'treat', start, prompt, message: `crew attempt ${attempt}` });
  if (made.reason) {
    end(ctx, 'unsolved', made.reason);
    return { limit: made.reason };
  }
  const { commit, branch } = made;
  const { status, exitCode, stdout } = made.result;
  state.attempts[attempt - 1] = { attempt, branch, commit, status, exitCode, summary: replyText(stdout) };
  return { attempt, commit, status, files: filesBetween(ctx.ws, state.baseCommit, commit).length };
}

// Does this commit really fix the bug? Returns { changedFiles, failure }: no failure means it does.
function testCommit(ctx, commit) {
  const { state, cfg } = ctx;
  checkoutClean(ctx.ws, commit);
  const changedFiles = git(ctx.ws, ['diff', '--name-only', state.baseCommit, commit]).split('\n').filter(Boolean);
  if (changedFiles.some((f) => f.startsWith('test/'))) return { changedFiles, failure: 'do not change test files (nothing under test/ may be changed, added or deleted)' };
  const repro = reproOnce(cfg.project, ctx.ws, state.case);
  if (repro.code !== 0) return { changedFiles, failure: `repro test did not pass (exit ${repro.code}):\n${repro.output}` };
  return { changedFiles, failure: runExisting(cfg.project, ctx.ws).failure };
}

const fixOf = (ctx, { commit, branch }, changedFiles) => ({ commit, branch, changedFiles, diff: fixDiff(ctx.ws, ctx.state.baseCommit, commit) });

export function verify(ctx, attempt) {
  const { state } = ctx;
  const made = state.attempts?.[attempt - 1];
  if (!made) return { skipped: 'no attempt to verify' };
  const { changedFiles, failure } = testCommit(ctx, made.commit);
  if (!failure) {
    state.fix = fixOf(ctx, made, changedFiles);
    state.feedback = undefined;
    end(ctx, 'solved', `fixed on attempt ${attempt}`);
    return { verified: true };
  }
  state.feedback = failure;
  ctx.log('verify.failed', { attempt, failure: tail(failure, 400) });
  if (attempt >= MAX_ATTEMPTS) end(ctx, 'unsolved', `verification failed after ${MAX_ATTEMPTS - 1} retries`);
  return { verified: false, attempt };
}

// "NOSONAR" in a new line would make the gate pass without fixing anything.
const hidesFinding = (ws, from, to) => /^\+.*NOSONAR/im.test(git(ws, ['diff', '--unified=0', from, to, '--', '.', ':!.crew']));

function judgeGateFix(ctx, start, commit) {
  if (filesBetween(ctx.ws, start, commit).length === 0) return { result: 'NO_CHANGE' };
  if (hidesFinding(ctx.ws, start, commit)) return { result: 'HID_FINDING' };
  const { changedFiles, failure } = testCommit(ctx, commit);
  return failure ? { result: 'BROKE_TESTS', reason: tail(failure, 400) } : { result: 'APPLIED', changedFiles };
}

// Once, when SonarQube did not accept the fix: Tirion gets the findings. The tested fix stays the fix
// unless the new code passes the same tests. The attempts are not touched, so the confidence stays the same.
export async function gateFix(ctx) {
  const { state, cfg } = ctx;
  if (state.gate?.status !== 'FAILED') return { skipped: 'the gate did not fail' };
  const findings = findingLines(state.gate);
  if (findings.length === 0) return { skipped: 'SonarQube gave no findings to work on' };
  const timeLeft = cfg.limits.wallMs - ctx.elapsedMs();
  if (timeLeft < cfg.limits.tirionTimeoutSecs * 1000 + RESERVE_MS) {
    state.gateFix = { result: 'NOT_DONE', reason: 'not enough time left in this case' };
    return state.gateFix;
  }
  const { fix } = state;
  ctx.log('gate.fix_requested', { prUrl: state.gate.prUrl, sha: state.gate.sha, findings: findings.length });
  const made = await workOnBranch(ctx, { role: 'gate-fix', start: fix.commit, prompt: gateFixPrompt({ spec: state.case, project: cfg.project, findings }), message: 'crew gate fix' });
  const { changedFiles, ...judged } = made.reason ? { result: 'NOT_DONE', reason: made.reason } : judgeGateFix(ctx, fix.commit, made.commit);
  state.gateFix = { ...judged, commit: made.commit, previousCommit: fix.commit, summary: made.result && replyText(made.result.stdout) };
  if (judged.result === 'APPLIED') {
    state.fix = fixOf(ctx, made, changedFiles);
  } else {
    checkoutClean(ctx.ws, fix.commit);
    git(ctx.ws, ['branch', '-q', '-f', fix.branch, fix.commit]);
  }
  return { ...judged, commit: made.commit };
}

const VERDICT = /VERDICT:\s*(HOLDS|BROKEN)/i;

// The last line Tirion printed about why it failed.
function failureLine({ exitCode, timedOut, stderr, stdout }) {
  const last = String(stderr || stdout).trim().split('\n').at(-1).slice(0, 300);
  return `${timedOut ? 'timed out' : `exit ${exitCode}`}: ${last}`;
}

// Report only: if Tirion changed anything, the changes are thrown away and flagged.
// A call that fails (also after all retries) keeps the verified fix: COULD_NOT_CHECK.
export async function secondOpinion(ctx) {
  const { state, cfg } = ctx;
  checkoutClean(ctx.ws, state.fix.commit);
  writeRepro(ctx.ws, cfg.project, state.case);
  const asked = await askTirion(ctx, 'second-opinion', secondOpinionPrompt({ spec: state.case, project: cfg.project }));
  removeProbe(ctx.ws);
  if (!asked.result) {
    state.outcome = 'unsolved';
    state.reason = asked.reason;
    ctx.log('case.ended', { outcome: 'unsolved', reason: asked.reason, fixKept: true });
    return { limit: asked.reason };
  }
  const dirty = git(ctx.ws, ['status', '--porcelain']).trim() !== '' || git(ctx.ws, ['rev-parse', 'HEAD']).trim() !== state.fix.commit;
  if (dirty) checkoutClean(ctx.ws, state.fix.commit);
  const { result } = asked;
  const failed = result.exitCode !== 0 || result.timedOut;
  const verdict = failed ? 'COULD_NOT_CHECK' : (VERDICT.exec(fullReply(result.stdout))?.[1]?.toUpperCase() ?? 'UNKNOWN');
  state.secondOpinion = { verdict, modified: dirty, summary: failed ? failureLine(result) : replyText(result.stdout) };
  return { verdict, modified: dirty };
}

export function report(ctx) {
  const { state } = ctx;
  state.outcome ??= 'unsolved';
  const path = join(ctx.cfg.root, 'reports', reportName(state));
  writeFileAtomic(path, buildReport(state, ctx.ws));
  state.finished = true;
  ctx.log('report.written', { path, outcome: state.outcome });
  return { path, outcome: state.outcome };
}
