// The case builder. Run with:  node src/build-cases.js [--workspaces=DIR] [--max=3]
// Other flags (--since, --until, --start, --append) are described in build-options.js.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARKED_PINNED_COMMIT, PROJECT_ROOT, assertOutsideProject, workspaceRoot } from './config.js';
import { MAX_CASE_NUMBER, caseId, parseBuildOptions } from './build-options.js';
import { changedSpecNames, classifyCommit, listCommits } from './candidates.js';
import { NeedsInstallScripts, verifyCandidate } from './verify.js';
import { assertHiddenTestsAbsent, assertNoLaterHistory, createWorkspace, laterCommits } from './workspace.js';
import { buildAnswerJson, buildCaseJson, findLeaks } from './case-files.js';
import { git } from './util.js';

const argv = process.argv.slice(2);
const repo = join(PROJECT_ROOT, 'work', 'marked');
const tmpRoot = join(PROJECT_ROOT, 'work', 'tmp');
const casesDir = join(PROJECT_ROOT, 'cases');
const answersDir = join(PROJECT_ROOT, 'answers');
const wsRoot = workspaceRoot(argv, process.env);
assertOutsideProject(wsRoot);

// Step 1: clone marked into work/ (only if it is not there yet).
if (!existsSync(join(repo, '.git'))) {
  mkdirSync(join(PROJECT_ROOT, 'work'), { recursive: true });
  git(PROJECT_ROOT, ['clone', 'https://github.com/markedjs/marked', repo], { timeoutMs: 600_000 });
}

const options = parseBuildOptions(argv, existsSync(casesDir) ? readdirSync(casesDir) : []);
const { append, max } = options;

if (!append) {
  rmSync(casesDir, { recursive: true, force: true });
  rmSync(answersDir, { recursive: true, force: true });
}
mkdirSync(casesDir, { recursive: true });
mkdirSync(answersDir, { recursive: true });

const rejected = [];
const accepted = [];
const commits = listCommits(repo, options.since, options.until, MARKED_PINNED_COMMIT);
console.log(`${commits.length} commits from ${options.since} to ${options.until} (searching from pinned commit ${MARKED_PINNED_COMMIT.slice(0, 8)}). Looking for ${max} working cases.`);

// Check one commit and, when it works, write it as case id. Returns why not, or undefined.
function buildCase(c, id) {
  const parent = c.parents[0];
  // In append mode the commits are old: also ask the crew's own repro test.
  const v = verifyCandidate({ repo, parent, fix: c.hash, specNames: changedSpecNames(c.files), tmpRoot, crewCheck: append });
  if (!v.ok) return v.reason;

  const changedFiles = c.files.map((f) => f.path);
  const hiddenTests = c.files
    .filter((f) => f.path.startsWith('test/') && f.status !== 'D')
    .map((f) => ({ path: f.path, content: git(repo, ['show', `${c.hash}:${f.path}`]) }));

  const caseJson = buildCaseJson({ id, version: v.version, symptom: v.symptom });
  const caseText = JSON.stringify(caseJson, null, 2) + '\n';
  const leaks = findLeaks(caseText, { fix: c.hash, subject: c.subject });
  if (leaks.length) return `case.json would leak: ${leaks.join(', ')}`;

  const dest = join(wsRoot, id);
  createWorkspace({ repo, parent, dest });
  assertNoLaterHistory(dest, laterCommits(repo, parent));
  assertHiddenTestsAbsent(dest, hiddenTests);

  mkdirSync(join(casesDir, id), { recursive: true });
  writeFileSync(join(casesDir, id, 'case.json'), caseText);
  const answer = buildAnswerJson({ id, fix: c.hash, parent, subject: c.subject, changedFiles, hiddenTests });
  writeFileSync(join(answersDir, `${id}.json`), JSON.stringify(answer, null, 2) + '\n');
  return undefined;
}

// What a commit that failed halfway may have left of its case.
function removeCase(id) {
  for (const path of [join(casesDir, id), join(answersDir, `${id}.json`), join(wsRoot, id)]) {
    rmSync(path, { recursive: true, force: true });
  }
}

try {
  for (const c of commits) {
    const number = options.start + accepted.length;
    if (accepted.length >= max || number > MAX_CASE_NUMBER) break;
    const short = c.hash.slice(0, 8);
    const reject = (reason) => {
      rejected.push({ commit: short, subject: c.subject, reason });
      console.log(`  reject ${short}: ${reason.split('\n')[0].slice(0, 110)}`);
    };

    const pre = classifyCommit(c);
    if (!pre.ok) { reject(pre.reason); continue; }

    console.log(`  checking ${short} ${c.subject}`);
    const id = caseId(number);
    let reason;
    try {
      reason = buildCase(c, id);
    } catch (err) {
      // An old commit may break in ways not foreseen: reject it, keep building the others.
      if (!append) throw err;
      removeCase(id);
      reason = `could not be built: ${err.message}`;
    }
    if (reason) { reject(reason); continue; }
    accepted.push({ id, commit: short, subject: c.subject });
    console.log(`  ACCEPT ${short} as ${id} (workspace: ${join(wsRoot, id)})`);
  }
} catch (err) {
  // Without --append this stops the run; with --append the commit is rejected above.
  if (err instanceof NeedsInstallScripts) {
    console.error('\nSTOP: the build seems to need npm install scripts, which we do not run.\n' + err.message);
    process.exitCode = 2;
  } else {
    throw err;
  }
} finally {
  writeFileSync(join(answersDir, options.rejectedName), JSON.stringify(rejected, null, 2) + '\n');
  rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(`\n${accepted.length} case(s) accepted, ${rejected.length} commit(s) rejected (see answers/${options.rejectedName}).`);
