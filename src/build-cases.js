// The case builder. Run with:  node src/build-cases.js [--workspaces=DIR] [--max=3]
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARKED_PINNED_COMMIT, PROJECT_ROOT, assertOutsideProject, workspaceRoot } from './config.js';
import { changedSpecNames, classifyCommit, listCommits } from './candidates.js';
import { NeedsInstallScripts, verifyCandidate } from './verify.js';
import { assertHiddenTestsAbsent, assertNoLaterHistory, createWorkspace, laterCommits } from './workspace.js';
import { buildAnswerJson, buildCaseJson, findLeaks } from './case-files.js';
import { git } from './util.js';

const argv = process.argv.slice(2);
const max = Number(argv.find((a) => a.startsWith('--max='))?.slice(6) ?? 3);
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

rmSync(casesDir, { recursive: true, force: true });
rmSync(answersDir, { recursive: true, force: true });
mkdirSync(casesDir, { recursive: true });
mkdirSync(answersDir, { recursive: true });

const rejected = [];
const accepted = [];
const commits = listCommits(repo, '2026-01-01', '2027-01-01', MARKED_PINNED_COMMIT);
console.log(`${commits.length} commits in 2026 (searching from pinned commit ${MARKED_PINNED_COMMIT.slice(0, 8)}). Looking for ${max} working cases.`);

try {
  for (const c of commits) {
    if (accepted.length >= max) break;
    const short = c.hash.slice(0, 8);
    const reject = (reason) => {
      rejected.push({ commit: short, subject: c.subject, reason });
      console.log(`  reject ${short}: ${reason.split('\n')[0].slice(0, 110)}`);
    };

    const pre = classifyCommit(c);
    if (!pre.ok) { reject(pre.reason); continue; }

    const parent = c.parents[0];
    console.log(`  checking ${short} ${c.subject}`);
    const v = verifyCandidate({ repo, parent, fix: c.hash, specNames: changedSpecNames(c.files), tmpRoot });
    if (!v.ok) { reject(v.reason); continue; }

    const id = `case-${String(accepted.length + 1).padStart(3, '0')}`;
    const changedFiles = c.files.map((f) => f.path);
    const hiddenTests = c.files
      .filter((f) => f.path.startsWith('test/') && f.status !== 'D')
      .map((f) => ({ path: f.path, content: git(repo, ['show', `${c.hash}:${f.path}`]) }));

    const caseJson = buildCaseJson({ id, version: v.version, symptom: v.symptom });
    const caseText = JSON.stringify(caseJson, null, 2) + '\n';
    const leaks = findLeaks(caseText, { fix: c.hash, subject: c.subject });
    if (leaks.length) { reject(`case.json would leak: ${leaks.join(', ')}`); continue; }

    const dest = join(wsRoot, id);
    createWorkspace({ repo, parent, dest });
    assertNoLaterHistory(dest, laterCommits(repo, parent));
    assertHiddenTestsAbsent(dest, hiddenTests);

    mkdirSync(join(casesDir, id), { recursive: true });
    writeFileSync(join(casesDir, id, 'case.json'), caseText);
    const answer = buildAnswerJson({ id, fix: c.hash, parent, subject: c.subject, changedFiles, hiddenTests });
    writeFileSync(join(answersDir, `${id}.json`), JSON.stringify(answer, null, 2) + '\n');
    accepted.push({ id, commit: short, subject: c.subject });
    console.log(`  ACCEPT ${short} as ${id} (workspace: ${dest})`);
  }
} catch (err) {
  if (err instanceof NeedsInstallScripts) {
    console.error('\nSTOP: the build seems to need npm install scripts, which we do not run.\n' + err.message);
    process.exitCode = 2;
  } else {
    throw err;
  }
} finally {
  writeFileSync(join(answersDir, 'rejected.json'), JSON.stringify(rejected, null, 2) + '\n');
  rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(`\n${accepted.length} case(s) accepted, ${rejected.length} commit(s) rejected (see answers/rejected.json).`);
