// Step 3: check that a candidate fix really is a bug fix with a failing test.
//
//  1. build the PARENT commit (npm ci --ignore-scripts, then esbuild)
//  2. run the parent's existing tests: they must pass
//  3. add the fix's new spec tests: they must FAIL with an output mismatch
//  4. build the FIX commit: the same tests must PASS
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparisonFor } from './case-files.js';
import { git, run } from './util.js';

const HARNESS = join(dirname(fileURLToPath(import.meta.url)), 'spec-harness.js');
const REPRO = join(dirname(fileURLToPath(import.meta.url)), 'crew', 'repro-template.mjs');

// Thrown when the build seems to need npm install scripts. We never run them,
// so the whole run stops and the user decides.
export class NeedsInstallScripts extends Error {}

const INSTALL_SCRIPT_HINT = /postinstall|install script|esbuild.*(binary|platform|install)|spawn.*esbuild/i;

function tail(text, n = 400) {
  return text.trim().slice(-n);
}

// Export a commit (or only one path of it) into dest, with git alone (no sh or tar).
export function extractTree(repo, sha, dest, path = '.') {
  mkdirSync(dest, { recursive: true });
  const gitDir = git(repo, ['rev-parse', '--absolute-git-dir']).trim();
  // A separate index file: the index of the source repo is never touched.
  const index = `${resolve(dest)}.index`;
  try {
    return run('git', [`--git-dir=${gitDir}`, `--work-tree=${resolve(dest)}`, 'checkout', '-q', '-f', sha, '--', path], { cwd: dest, env: { GIT_INDEX_FILE: index } });
  } finally {
    rmSync(index, { force: true });
  }
}

// npm ci without install scripts, then marked's fast build.
function installAndBuild(dir) {
  const install = run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, timeoutMs: 300_000 });
  if (install.code !== 0) {
    if (INSTALL_SCRIPT_HINT.test(install.stderr)) throw new NeedsInstallScripts(tail(install.stderr));
    return { ok: false, reason: `npm ci failed: ${tail(install.stderr)}` };
  }
  const build = run('npm', ['run', 'build:esbuild'], { cwd: dir, timeoutMs: 120_000 });
  if (build.code !== 0) {
    const out = build.stdout + build.stderr;
    if (INSTALL_SCRIPT_HINT.test(out)) throw new NeedsInstallScripts(tail(out));
    return { ok: false, reason: `build failed: ${tail(out)}` };
  }
  return { ok: true };
}

// marked's own tests on this checkout (spec runner and unit tests).
function runExistingTests(dir, where = 'the parent') {
  const spec = run('node', ['--test', 'test/run-spec-tests.js'], { cwd: dir, timeoutMs: 180_000 });
  if (spec.code !== 0) return { ok: false, reason: `existing spec tests fail on ${where}: ${tail(spec.stdout + spec.stderr)}` };
  const unitDir = join(dir, 'test', 'unit');
  const unitFiles = (existsSync(unitDir) ? readdirSync(unitDir) : [])
    .filter((f) => f.endsWith('.test.js'))
    .map((f) => join('test', 'unit', f));
  // The crew runs these files; with none, "node --test" would run whatever it finds.
  if (unitFiles.length === 0) return { ok: false, reason: `no unit tests (test/unit/*.test.js) on ${where}` };
  const unit = run('node', ['--test', ...unitFiles], { cwd: dir, timeoutMs: 180_000 });
  if (unit.code !== 0) return { ok: false, reason: `existing unit tests fail on ${where}: ${tail(unit.stdout + unit.stderr)}` };
  return { ok: true };
}

// Copy the fix's version of the new spec files into specDir.
function writeNewSpecs(repo, fix, names, specDir) {
  for (const name of names) {
    for (const ext of ['md', 'html']) {
      const path = `test/specs/new/${name}.${ext}`;
      const r = run('git', ['-C', repo, 'show', `${fix}:${path}`]);
      if (r.code !== 0) return { ok: false, reason: `missing file: ${path}` };
      writeFileSync(join(specDir, `${name}.${ext}`), r.stdout);
    }
  }
  return { ok: true };
}

function runSpecs(dir, specDir, cwd) {
  const r = run('node', [HARNESS, dir, specDir], { cwd, timeoutMs: 60_000 });
  if (r.timedOut) return { ok: false, reason: 'new tests timed out' };
  const marker = r.stdout.lastIndexOf('@@RESULTS@@');
  if (r.code !== 0 || marker === -1) return { ok: false, reason: `new tests crashed: ${tail(r.stderr || r.stdout)}` };
  return { ok: true, results: JSON.parse(r.stdout.slice(marker + '@@RESULTS@@'.length)) };
}

// The crew's own repro test on a built checkout: 0 passes, 1 fails, anything else cannot run.
export function crewRepro(dir, symptom) {
  const crewDir = join(dir, '.crew');
  mkdirSync(crewDir, { recursive: true });
  copyFileSync(REPRO, join(crewDir, 'repro.mjs'));
  const spec = { libEntry: 'lib/marked.esm.js', options: symptom.options, comparison: comparisonFor(symptom.options), input: symptom.input, expectedOutput: symptom.expected };
  writeFileSync(join(crewDir, 'case.json'), JSON.stringify(spec));
  return run('node', [join(crewDir, 'repro.mjs')], { cwd: dir, timeoutMs: 60_000 }).code;
}

// Pure decision: compare the results on the parent and on the fix.
export function judgeNewTests(parentResults, fixResults) {
  if (parentResults.length === 0) return { ok: false, reason: 'no new spec tests were run' };
  const errored = parentResults.find((r) => r.status === 'error');
  if (errored) {
    return { ok: false, reason: `new test did not fail on an output mismatch on the parent (${errored.name}: ${errored.error})` };
  }
  const mismatch = parentResults.find((r) => r.status === 'mismatch');
  if (!mismatch) return { ok: false, reason: 'new tests already pass on the parent' };
  const notPassing = fixResults.find((r) => r.status !== 'pass');
  if (notPassing) {
    return { ok: false, reason: `new tests do not pass on the fix commit (${notPassing.name}: ${notPassing.status} ${notPassing.error ?? ''})`.trim() };
  }
  return { ok: true, symptom: mismatch };
}

function samePackageFiles(repo, parent, fix) {
  return run('git', ['-C', repo, 'diff', '--quiet', parent, fix, '--', 'package.json', 'package-lock.json']).code === 0;
}

// Returns {ok:true, symptom, version} or {ok:false, reason}.
export function verifyCandidate({ repo, parent, fix, specNames, tmpRoot, crewCheck = false }) {
  mkdirSync(tmpRoot, { recursive: true });
  const base = mkdtempSync(join(tmpRoot, 'verify-'));
  const dirs = [base];
  try {
    const parentDir = join(base, 'parent');
    const specDir = join(base, 'new-specs');
    mkdirSync(specDir);

    const ex = extractTree(repo, parent, parentDir);
    if (ex.code !== 0) return { ok: false, reason: `could not export parent: ${tail(ex.stderr)}` };
    const built = installAndBuild(parentDir);
    if (!built.ok) return built;
    const version = JSON.parse(readFileSync(join(parentDir, 'package.json'), 'utf8')).version;
    const baseline = runExistingTests(parentDir);
    if (!baseline.ok) return baseline;

    const specs = writeNewSpecs(repo, fix, specNames, specDir);
    if (!specs.ok) return specs;
    const onParent = runSpecs(parentDir, specDir, base);
    if (!onParent.ok) return onParent;
    const symptom = onParent.results.find((r) => r.status === 'mismatch');
    if (crewCheck && symptom && crewRepro(parentDir, symptom) !== 1) {
      return { ok: false, reason: "the crew's repro test does not fail on the parent" };
    }

    // Same dependencies: reuse the folder. Otherwise start a fresh one.
    let fixDir = parentDir;
    if (samePackageFiles(repo, parent, fix)) {
      for (const d of ['src', 'test', 'lib']) rmSync(join(parentDir, d), { recursive: true, force: true });
    } else {
      fixDir = join(base, 'fix');
    }
    const ex2 = extractTree(repo, fix, fixDir);
    if (ex2.code !== 0) return { ok: false, reason: `could not export fix: ${tail(ex2.stderr)}` };
    if (fixDir !== parentDir) {
      const built2 = installAndBuild(fixDir);
      if (!built2.ok) return { ok: false, reason: `fix commit: ${built2.reason}` };
    } else {
      const rebuilt = run('npm', ['run', 'build:esbuild'], { cwd: fixDir, timeoutMs: 120_000 });
      if (rebuilt.code !== 0) return { ok: false, reason: `fix commit: build failed: ${tail(rebuilt.stdout + rebuilt.stderr)}` };
    }
    const onFix = runSpecs(fixDir, specDir, base);
    if (!onFix.ok) return { ok: false, reason: `fix commit: ${onFix.reason}` };
    if (crewCheck && symptom && crewRepro(fixDir, symptom) !== 0) {
      return { ok: false, reason: "the crew's repro test does not pass on the fix commit" };
    }

    // The parent's own tests (not the fix's changed ones) must still pass on the fix.
    rmSync(join(fixDir, 'test'), { recursive: true, force: true });
    const exTests = extractTree(repo, parent, fixDir, 'test');
    if (exTests.code !== 0) return { ok: false, reason: `could not export parent tests: ${tail(exTests.stderr)}` };
    const regress = runExistingTests(fixDir, 'the fix commit (using the parent\'s tests)');
    if (!regress.ok) return regress;

    const verdict = judgeNewTests(onParent.results, onFix.results);
    if (!verdict.ok) return verdict;
    return { ok: true, symptom: verdict.symptom, version };
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  }
}
