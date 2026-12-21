// Time of death: the first commit where the repro test fails.
//
// 1. Walk back (1, 2, 4, 8 ... commits) until a commit passes the repro test: that is "good".
//    If the oldest commit still fails, the bug is older than the history.
// 2. git bisect run between good and the newest commit. A commit that cannot build is
//    skipped (exit 125), never marked bad.
// 3. Self-check: the test fails at the found commit and passes at its parent.
import { spawnSync } from 'node:child_process';
import { resolveExe } from '../exe.js';
import { git } from '../util.js';
import { checkoutClean, reproOnce, TEST_COMMIT_SCRIPT } from './project.js';

const FIRST_BAD = /^([0-9a-f]{40}) is the first bad commit/m;

// Positions in the newest-first commit list to probe: 1, 2, 4 ... and finally the oldest.
export function probeIndexes(count) {
  const indexes = [];
  for (let i = 1; i < count - 1; i *= 2) indexes.push(i);
  if (count > 1) indexes.push(count - 1);
  return indexes;
}

function findGoodCommit(project, ws, spec, commits, timeLeft) {
  const probes = [];
  let oldestFailing;
  for (const index of probeIndexes(commits.length)) {
    if (timeLeft() <= 0) return { probes, reason: 'time cap reached while looking for a passing commit' };
    checkoutClean(ws, commits[index]);
    const { code } = reproOnce(project, ws, spec);
    probes.push({ commit: commits[index], code });
    if (code === 0) return { good: commits[index], probes };
    if (code === 1 && index === commits.length - 1) return { olderThanHistory: true, probes };
    if (code === 1) oldestFailing = commits[index];
  }
  const seen = oldestFailing ? `the oldest buildable commit tried that fails is ${oldestFailing.slice(0, 10)}; older ones cannot be built` : 'no commit tried could be built';
  return { probes, reason: `no commit passes the repro test (${seen})` };
}

function runBisect(project, ws, spec, bad, good, timeLeft) {
  git(ws, ['bisect', 'start', bad, good]);
  const r = spawnSync(resolveExe('git'), ['bisect', 'run', process.execPath, TEST_COMMIT_SCRIPT, ws], {
    cwd: ws,
    encoding: 'utf8',
    timeout: Math.max(timeLeft(), 1000),
    env: { ...process.env, CREW_PROJECT_JSON: JSON.stringify({ libEntry: project.libEntry, build: project.build }), CREW_SPEC_JSON: JSON.stringify(spec) },
  });
  const found = FIRST_BAD.exec(r.stdout ?? '')?.[1];
  spawnSync(resolveExe('git'), ['bisect', 'reset'], { cwd: ws });
  if (found) return { commit: found };
  const timedOut = r.error?.code === 'ETIMEDOUT';
  return { reason: timedOut ? 'bisect hit the time cap' : 'bisect could not decide (too many commits cannot build)' };
}

// Check the answer: fails at the commit, passes at its parent.
function selfCheck(project, ws, spec, commit) {
  const parent = git(ws, ['rev-list', '--parents', '-n', '1', commit]).trim().split(' ')[1];
  checkoutClean(ws, commit);
  const atCommit = reproOnce(project, ws, spec).code;
  if (!parent) return { parent: null, verified: false };
  checkoutClean(ws, parent);
  const atParent = reproOnce(project, ws, spec).code;
  return { parent, verified: atCommit === 1 && atParent === 0 };
}

// Returns { commit, subject, parent, verified } or { olderThanHistory } or { inconclusive }, plus probes.
export function findTimeOfDeath({ project, ws, spec, base, capMs = 600_000, now = Date.now }) {
  const deadline = now() + capMs;
  const timeLeft = () => deadline - now();
  spawnSync(resolveExe('git'), ['bisect', 'reset'], { cwd: ws });
  try {
    const commits = git(ws, ['rev-list', base]).split('\n').filter(Boolean);
    const start = findGoodCommit(project, ws, spec, commits, timeLeft);
    if (start.olderThanHistory) return { olderThanHistory: true, probes: start.probes };
    if (!start.good) return { inconclusive: start.reason, probes: start.probes };
    const result = runBisect(project, ws, spec, base, start.good, timeLeft);
    if (!result.commit) return { inconclusive: result.reason, probes: start.probes };
    const check = selfCheck(project, ws, spec, result.commit);
    const subject = git(ws, ['log', '-1', '--format=%s', result.commit]).trim();
    return { commit: result.commit, subject, ...check, probes: start.probes };
  } finally {
    spawnSync(resolveExe('git'), ['bisect', 'reset'], { cwd: ws });
    checkoutClean(ws, base);
  }
}
