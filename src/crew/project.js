// How the crew builds and tests one project. A project is a plain object:
//   libEntry              built file the repro test imports
//   install, build        commands as arrays (install is run by "prepare", never during a run)
//   existingTests(ws)     list of commands (arrays) that must pass
//   runHiddenTests(...)   used only by grade
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { insideOrThrow } from './ids.js';
import { fileURLToPath } from 'node:url';
import { git, run } from '../util.js';
import { tail } from './files.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const TEST_COMMIT_SCRIPT = join(HERE, 'test-commit.js');

// Scripts of the second opinion. They are removed so that they never affect a check.
export function removeProbe(ws) {
  rmSync(insideOrThrow(ws, join('.crew', 'probe')), { recursive: true, force: true });
}

// Put the repro test into <ws>/.crew and keep the folder out of git.
export function writeRepro(ws, project, spec) {
  insideOrThrow(ws, project.libEntry);
  const dir = insideOrThrow(ws, '.crew');
  mkdirSync(dir, { recursive: true });
  removeProbe(ws);
  copyFileSync(join(HERE, 'repro-template.mjs'), insideOrThrow(ws, join(dir, 'repro.mjs')));
  const data = { ...spec, libEntry: project.libEntry };
  writeFileSync(insideOrThrow(ws, join(dir, 'case.json')), JSON.stringify(data, null, 2));
  const exclude = insideOrThrow(ws, join('.git', 'info', 'exclude'));
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  if (!current.split('\n').includes('.crew/')) appendFileSync(exclude, '\n.crew/\n');
}

// Build the checkout and run the repro test once. code: 0 passes, 1 fails (bug), 125 cannot run.
// The repro files are always rewritten from the case first: .crew/ survives git clean,
// so Tirion could have edited them.
export function reproOnce(project, ws, spec) {
  writeRepro(ws, project, spec);
  rmSync(insideOrThrow(ws, project.libEntry), { force: true });
  const [cmd, ...args] = project.build;
  const built = run(cmd, args, { cwd: ws, timeoutMs: 180_000 });
  if (built.code !== 0) return { code: 125, output: `build failed: ${tail(built.stdout + built.stderr)}` };
  const r = run(process.execPath, [insideOrThrow(ws, join('.crew', 'repro.mjs'))], { cwd: ws, timeoutMs: 60_000 });
  const code = r.code === 0 || r.code === 1 ? r.code : 125;
  return { code, output: tail(r.stdout + r.stderr, 1200) };
}

// Run all existing tests. Returns { ok } or { ok: false, failure }.
export function runExisting(project, ws) {
  for (const [cmd, ...args] of project.existingTests(ws)) {
    const r = run(cmd, args, { cwd: ws, timeoutMs: 240_000 });
    if (r.code !== 0) return { ok: false, failure: `${[cmd, ...args].join(' ')} failed:\n${tail(r.stdout + r.stderr, 1500)}` };
  }
  return { ok: true };
}

// Make the workspace match a commit exactly (tracked files; ignored files such as node_modules stay).
// node_modules is kept on purpose: the .gitignore of an old commit may not list it.
export function cleanTree(ws) {
  git(ws, ['clean', '-fdq', '-e', 'node_modules']);
}

export function checkoutClean(ws, ref) {
  git(ws, ['checkout', '-q', '-f', ref]);
  cleanTree(ws);
}
