// The SonarQube gate: a fix that passed its tests becomes a pull request on our own fork, and
// SonarQube Cloud checks exactly that commit. Only this file uses the GitHub login or a SonarQube token.
//
// SonarQube's Free plan checks a pull request only when it goes into the project's main branch. So
// the main branch of the FORK is moved to the base commit of the case first, and SonarQube has to scan
// it there, because it compares a pull request with the latest scan of main. One case at a time.
//
// All git work happens in a temporary repository that borrows the objects of the workspace. Tirion can
// write to the workspace, so hooks or git settings found there must never run next to the GitHub login.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveExe } from '../exe.js';
import { git, run, secretEnv } from '../util.js';
import { tail } from './files.js';
import { plainText } from './gate-result.js';
import { withoutLocalPaths } from './nights.js';

export const CHECK_NAME = 'SonarCloud Code Analysis';
const SONAR_URL = 'https://sonarcloud.io/';
const MINUTE = 60_000;
// Kept free at the end of a case, so that waiting for SonarQube can not use up the second opinion.
export const RESERVE_MS = 3 * MINUTE;
const PUBLISH_TRIES = 3;
const MAX_ISSUES = 20;

// Under 10 minutes on purpose: "npm run verify" reports 10 minutes without a log line as a gap.
const DEFAULTS = { pollMs: 20_000, maxMs: 9 * MINUTE };

const FORK = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;
const PROJECT_KEY = /^[A-Za-z0-9_.:-]+$/;
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SHA = /^[0-9a-f]{40,64}$/;

// A mistake in the setup: trying again would not help.
class SetupError extends Error {}

// { fork, project } from --gate-fork and --gate-project (or NIGHT_GATE_FORK and NIGHT_GATE_PROJECT),
// or undefined: without settings the gate is off.
export function gateSettings(argv = [], env = {}) {
  const value = (flag, name) => argv.find((a) => a.startsWith(`--${flag}=`))?.slice(flag.length + 3) || env[name] || undefined;
  const fork = value('gate-fork', 'NIGHT_GATE_FORK');
  const project = value('gate-project', 'NIGHT_GATE_PROJECT');
  if (!fork && !project) return undefined;
  if (!fork || !project) throw new Error('the gate needs both --gate-fork=OWNER/REPO and --gate-project=KEY');
  if (!FORK.test(fork)) throw new Error(`invalid --gate-fork ${JSON.stringify(fork)}: expected OWNER/REPO`);
  if (!PROJECT_KEY.test(project)) throw new Error(`invalid --gate-project ${JSON.stringify(project)}`);
  if (/^markedjs\//i.test(fork)) throw new Error('--gate-fork must be your own fork, never the markedjs organisation');
  return { fork, project };
}

// Everything the gate needs. The functions can be replaced, so tests need no network.
export function gateTools(cfg, target) {
  return { ...DEFAULTS, url: `https://github.com/${target.fork}.git`, gh: runGh, sonar: askSonar, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), ...cfg.gate, ...target };
}

// A token must not reach a log, a state file or a report, not even inside an error message.
export function withoutTokens(text, env = process.env) {
  return Object.values(secretEnv(env)).filter(Boolean).reduce((out, token) => out.replaceAll(token, '<token>'), String(text ?? ''));
}

function runGh(args, input) {
  return run(resolveExe('gh'), args, { input, timeoutMs: MINUTE, env: { ...secretEnv(), GH_PROMPT_DISABLED: '1' } });
}

async function askSonar(path, params) {
  const url = new URL(path, SONAR_URL);
  url.search = new URLSearchParams(params).toString();
  const token = process.env.SONAR_TOKEN;
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`SonarQube answered ${response.status} to ${path}`);
  return response.json();
}

function ghJson(gate, args, body) {
  const input = body === undefined ? undefined : JSON.stringify(body);
  const result = gate.gh(['api', ...args, ...(input === undefined ? [] : ['--input', '-'])], input);
  if (result.code !== 0) throw new Error(`gh api ${args.at(-1)} failed: ${tail(result.stderr || result.error?.message, 300)}`);
  return JSON.parse(result.stdout);
}

// The gate force-pushes to the main branch of this repository, so it must really be a fork.
function forkMainBranch(gate) {
  const repo = ghJson(gate, [`repos/${gate.fork}`]);
  if (repo.fork !== true) throw new SetupError(`${gate.fork} is not a fork, and the gate never pushes to any other repository`);
  if (!BRANCH.test(repo.default_branch ?? '')) throw new SetupError(`${gate.fork} has no usable main branch`);
  return repo.default_branch;
}

// A bare repository that can read the commits of the workspace and has none of its hooks and settings.
export async function withTempRepo(ws, work) {
  const dir = mkdtempSync(join(tmpdir(), 'crew-gate-'));
  try {
    git(dir, ['init', '-q', '--bare', '--template=']);
    mkdirSync(join(dir, 'objects', 'info'), { recursive: true });
    writeFileSync(join(dir, 'objects', 'info', 'alternates'), `${join(ws, '.git', 'objects').replaceAll('\\', '/')}\n`);
    return await work(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

// [{ mode, sha, path }] of the files the fix changed, without the crew's own files. mode 0 is a deleted file.
function changedEntries(dir, base, commit) {
  const parts = git(dir, ['diff-tree', '-r', '-z', '--raw', '--no-renames', base, commit]).split('\0');
  const entries = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [, mode, , sha] = parts[i].split(' ');
    entries.push({ mode: Number(mode) === 0 ? '0' : mode, sha, path: parts[i + 1] });
  }
  return entries.filter(({ path }) => path !== '.crew' && !path.startsWith('.crew/'));
}

const titleOf = (state) => `${state.caseId}: ${plainText(state.case?.summary, 80).replaceAll('@', '')}`;

// One commit on top of the base commit with only the files of the fix. The author, message and dates
// are always the same for a run, so doing this again gives the same commit.
export function buildCommit(dir, state) {
  const { baseCommit, fix } = state;
  const entries = changedEntries(dir, baseCommit, fix.commit);
  if (entries.length === 0) throw new SetupError('the fix changes no files');
  const index = { env: { GIT_INDEX_FILE: join(dir, 'gate-index') } };
  git(dir, ['read-tree', baseCommit], index);
  git(dir, ['update-index', '-z', '--index-info'], { ...index, input: entries.map((e) => `${e.mode} ${e.sha}\t${e.path}\0`).join('') });
  const tree = git(dir, ['write-tree'], index).trim();
  const date = `${git(dir, ['show', '-s', '--format=%ct', baseCommit]).trim()} +0000`;
  const [name, email] = ['Bug Autopsy Crew', 'crew@localhost'];
  const env = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date };
  const sha = git(dir, ['commit-tree', tree, '-p', baseCommit], { env, input: `${titleOf(state)}\n\nRun: ${state.runId}\n` }).trim();
  return { sha, files: entries.map((e) => e.path) };
}

// git asks gh for the login, so no token is ever part of a command or an address.
function loginOptions(url) {
  if (!url.startsWith('https://')) return [];
  return ['-c', 'credential.helper=', '-c', `credential.helper=!"${resolveExe('gh').replaceAll('\\', '/')}" auth git-credential`];
}

// Make a branch of the fork point at a commit. Returns false when it did already.
function pushBranch(dir, gate, branch, sha) {
  const ref = `refs/heads/${branch}`;
  const opts = { env: { ...secretEnv(), GIT_TERMINAL_PROMPT: '0' }, timeoutMs: 3 * MINUTE };
  const login = loginOptions(gate.url);
  const line = git(dir, [...login, 'ls-remote', gate.url, ref], opts).split('\n').find((l) => l.endsWith(`\t${ref}`));
  const now = line?.split('\t')[0] ?? '';
  if (now === sha) return false;
  // The lease refuses the push when somebody else moved the branch since it was read.
  git(dir, [...login, 'push', '-q', `--force-with-lease=${ref}:${now}`, gate.url, `${sha}:${ref}`], opts);
  return true;
}

// Move the main branch of the fork, for "crew gate restore".
export function pushMain(dir, gate, commit) {
  const branch = forkMainBranch(gate);
  return { branch, moved: pushBranch(dir, gate, branch, commit) };
}

const timeLeft = (ctx, deadline) => ctx.cfg.now() + ctx.gate.pollMs <= deadline;

// Ask again and again until there is an answer or no time is left. A failed question is asked again too.
async function poll(ctx, deadline, ask) {
  for (let lastError; ;) {
    try {
      const answer = await ask();
      if (answer !== undefined) return { answer };
      lastError = undefined;
    } catch (error) {
      lastError = error.message;
    }
    if (!timeLeft(ctx, deadline)) return { lastError };
    await ctx.gate.sleep(ctx.gate.pollMs);
  }
}

// SonarQube compares with the latest scan of main: that has to be the base commit of this case.
async function waitForBaseScan(ctx, branch, deadline) {
  const { gate, state } = ctx;
  const { answer } = await poll(ctx, deadline, async () => {
    const { analyses } = await gate.sonar('api/project_analyses/search', { project: gate.project, branch, ps: '1' });
    return analyses?.[0]?.revision === state.baseCommit ? true : undefined;
  });
  return answer === true;
}

function fenced(text) {
  const longest = Math.max(2, ...(String(text).match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

// Everything from the case goes into code blocks, so it can not mention people or link issues.
export function pullRequestText(ctx, files) {
  const { state, cfg } = ctx;
  const spec = state.case ?? {};
  const again = state.gateFix?.result === 'APPLIED' ? ' The code was then changed once more for SonarQube, and the same tests passed again.' : '';
  return [
    'The Bug Autopsy Crew made this fix without help. A person decides about merging it.',
    '## Symptom',
    fenced(`${spec.summary}\n${spec.call} with options ${JSON.stringify(spec.options)}`),
    `Input:\n${fenced(spec.input)}`,
    `Expected output:\n${fenced(spec.expectedOutput)}`,
    '## Test evidence',
    `The repro test failed before the fix:\n${fenced(withoutLocalPaths(state.reproOutput, cfg))}`,
    `On the fix, the repro test and all existing tests pass (attempt ${state.attempts?.length ?? 1}).${again}`,
    '## Changed files',
    files.map((f) => `- \`${plainText(f)}\``).join('\n'),
    `Run: \`${state.runId}\``,
  ].join('\n\n');
}

function findPullRequest(gate, head) {
  const query = new URLSearchParams({ head: `${gate.fork.split('/')[0]}:${head}`, state: 'all' });
  return ghJson(gate, [`repos/${gate.fork}/pulls?${query}`]).find((pr) => pr.head?.ref === head);
}

// Look first: a crash after the pull request was opened must not open a second one.
function pullRequest(ctx, { head, base, files }) {
  const { gate, state } = ctx;
  const found = findPullRequest(gate, head);
  if (found) return { pr: found, opened: false };
  const body = { title: titleOf(state), head, base, body: pullRequestText(ctx, files) };
  return { pr: ghJson(gate, ['-X', 'POST', `repos/${gate.fork}/pulls`], body), opened: true };
}

// The fix as a pull request on the fork. Safe to repeat at any point.
export async function publishFix(ctx, deadline) {
  const { gate, state } = ctx;
  const base = forkMainBranch(gate);
  const head = `crew/${state.runId}`;
  return withTempRepo(ctx.ws, async (dir) => {
    const { sha, files } = buildCommit(dir, state);
    pushBranch(dir, gate, base, state.baseCommit);
    const baseScanned = await waitForBaseScan(ctx, base, deadline);
    const pushed = pushBranch(dir, gate, head, sha);
    const { pr, opened } = pullRequest(ctx, { head, base, files });
    const published = { sha, prNumber: pr.number, prUrl: pr.html_url };
    ctx.log('gate.published', { ...published, base: state.baseCommit, baseScanned, pushed, opened });
    return { ...published, baseScanned };
  });
}

// The check of exactly this commit, once it is complete. Results for other commits are not looked at.
function finishedCheck(gate, sha) {
  const query = new URLSearchParams({ check_name: CHECK_NAME });
  const { check_runs: runs = [] } = ghJson(gate, [`repos/${gate.fork}/commits/${sha}/check-runs?${query}`]);
  const [newest] = runs.filter((c) => c.name === CHECK_NAME && c.head_sha === sha).sort((a, b) => b.id - a.id);
  return newest?.status === 'completed' ? newest : undefined;
}

// Why the gate failed: the failed conditions and the open issues.
async function readReasons(gate, prNumber) {
  const pullRequest = String(prNumber);
  const { projectStatus } = await gate.sonar('api/qualitygates/project_status', { projectKey: gate.project, pullRequest });
  const { issues = [] } = await gate.sonar('api/issues/search', { componentKeys: gate.project, pullRequest, issueStatuses: 'OPEN,CONFIRMED', ps: String(MAX_ISSUES) });
  return {
    conditions: (projectStatus?.conditions ?? []).filter((c) => c.status === 'ERROR').map((c) => ({ metric: plainText(c.metricKey, 80), actual: plainText(c.actualValue, 40), limit: plainText(c.errorThreshold, 40) })),
    issues: issues.map((i) => ({ rule: plainText(i.rule, 80), severity: plainText(i.severity, 20), file: plainText(String(i.component ?? '').slice(gate.project.length + 1), 200), line: i.line ?? i.textRange?.startLine ?? null, message: plainText(i.message) })),
  };
}

const notChecked = (reason) => ({ status: 'NOT_CHECKED', reason, issues: [] });

// { status, issues, reason? }. Only a finished check of this commit gives PASSED or FAILED.
export async function waitForGate(ctx, published, deadline) {
  const { gate } = ctx;
  if (!SHA.test(published.sha)) return notChecked('the commit is not known');
  const { answer: check, lastError } = await poll(ctx, deadline, () => finishedCheck(gate, published.sha));
  if (!check) return notChecked(lastError ?? 'SonarQube did not answer in time');
  if (check.conclusion === 'success') return { status: 'PASSED', issues: [] };
  if (check.conclusion !== 'failure') return notChecked(`the check ended as "${plainText(check.conclusion, 40)}"`);
  try {
    return { status: 'FAILED', ...(await readReasons(gate, published.prNumber)) };
  } catch (error) {
    return { status: 'FAILED', issues: [], reason: `the findings could not be read: ${error.message}` };
  }
}

async function publishWithRetries(ctx, deadline) {
  for (let n = 1; ; n++) {
    try {
      return await publishFix(ctx, deadline);
    } catch (error) {
      if (n >= PUBLISH_TRIES || error instanceof SetupError || !timeLeft(ctx, deadline)) throw error;
      await ctx.gate.sleep(ctx.gate.pollMs);
    }
  }
}

// One round of the gate. It never throws: a gate that does not work must not cost a tested fix.
export async function checkGate(ctx, round) {
  const { state, gate, cfg } = ctx;
  const now = cfg.now();
  const deadline = Math.min(now + gate.maxMs, now + cfg.limits.wallMs - ctx.elapsedMs() - RESERVE_MS);
  let published = {};
  let result;
  try {
    if (deadline <= now) throw new Error('no time left in this case');
    published = await publishWithRetries(ctx, deadline);
    result = published.baseScanned ? await waitForGate(ctx, published, deadline) : notChecked('SonarQube did not scan the base commit in time');
  } catch (error) {
    result = notChecked(error.message);
  }
  // When the second round can not publish, the pull request of the first one is still there.
  const { sha, prUrl = state.gate?.prUrl, prNumber = state.gate?.prNumber } = published;
  const found = { round, ...result, sha, prUrl, prNumber };
  if (found.reason) found.reason = plainText(withoutLocalPaths(withoutTokens(found.reason), cfg));
  state.gate = { ...found, checkedAt: new Date(cfg.now()).toISOString() };
  state.gateChecks = [...(state.gateChecks ?? []).filter((c) => c.round !== round), state.gate];
  ctx.log('gate.result', found);
  return { status: found.status, sha, prUrl, issues: found.issues.length, reason: found.reason };
}
