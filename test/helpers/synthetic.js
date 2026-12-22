// A tiny fake world for crew tests: a project root with one case, a git workspace
// with a bug introduced in its third commit, and a plan for the fake Tirion.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { git } from '../../src/util.js';
import { DEFAULT_LIMITS } from '../../src/crew/config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FAKE_TIRION = join(HERE, 'fake-tirion.js');

const GOOD = "export class Marked {\n  constructor(options) { this.options = options; }\n  parse(input) { return `<p>${input.trim()}</p>\\n`; }\n}\n";
const BAD = GOOD.replace('input.trim()', "(input.includes('x') ? input.toUpperCase() : input).trim()");
const BUILD = "import { cpSync, mkdirSync } from 'node:fs';\nmkdirSync('lib', { recursive: true });\ncpSync('src/marked.js', 'lib/marked.esm.js');\n";
const EXISTING = "import { Marked } from './lib/marked.esm.js';\nif (new Marked({}).parse('  hello ') !== '<p>hello</p>\\n') process.exit(1);\n";

const INPUT = 'x marks the spot\n';
export const EXPECTED = '<p>x marks the spot</p>\n';

const write = (dir, path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};

function commit(ws, message) {
  git(ws, ['add', '-A']);
  git(ws, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', message]);
  return git(ws, ['rev-parse', 'HEAD']).trim();
}

// Returns { root, workspaceRoot, ws, badCommit, patch, projectFile, cfg(overrides), plan(calls) }.
export async function makeWorld({ caseId = 'case-001', expected = EXPECTED } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'crew-test-'));
  const root = join(tmp, 'project');
  const workspaceRoot = join(tmp, 'workspaces');
  const ws = join(workspaceRoot, caseId);
  mkdirSync(join(ws, 'node_modules'), { recursive: true });
  git(ws, ['init', '-q', '-b', 'main']);
  write(ws, '.gitignore', 'lib/\nnode_modules/\n');
  write(ws, 'build.js', BUILD);
  write(ws, 'existing.test.js', EXISTING);
  write(ws, 'src/marked.js', GOOD);
  commit(ws, 'initial');
  write(ws, 'notes.txt', 'notes');
  commit(ws, 'add notes');
  write(ws, 'src/marked.js', BAD);
  const badCommit = commit(ws, 'rewrite parse');
  write(ws, 'notes.txt', 'more notes');
  commit(ws, 'more notes');
  write(ws, 'other.txt', 'other');
  commit(ws, 'other');
  const patch = join(tmp, 'fix.patch');
  writeFileSync(patch, git(ws, ['diff', 'HEAD', `${badCommit}~1`, '--', 'src/marked.js']));

  const spec = { id: caseId, summary: 'wrong output', call: 'new Marked(options).parse(input)', options: {}, comparison: 'html-equivalent', comparisonNote: 'compared as HTML', input: INPUT, expectedOutput: expected, actualOutput: '<p>X MARKS THE SPOT</p>\n' };
  write(root, `cases/${caseId}/case.json`, JSON.stringify(spec));
  const projectFile = join(tmp, 'project.mjs');
  const project = { libEntry: 'lib/marked.esm.js', build: ['node', 'build.js'], existingTests: () => [['node', 'existing.test.js']] };
  writeFileSync(projectFile, `export default { libEntry: 'lib/marked.esm.js', build: ['node', 'build.js'], existingTests: () => [['node', 'existing.test.js']], runHiddenTests: ({ ws, commit }) => { const src = execFileSync('git', ['show', commit + ':src/marked.js'], { cwd: ws, encoding: 'utf8' }); return { passed: !src.includes('toUpperCase'), detail: 'synthetic hidden check' }; } };\n`.replace("export default", "import { execFileSync } from 'node:child_process';\nexport default"));

  const plan = (calls) => {
    const file = join(tmp, `plan-${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(file, JSON.stringify({ countFile: `${file}.count`, calls }));
    return file;
  };
  const cfg = (planFile, limits = {}) => ({
    root,
    workspaceRoot,
    project,
    baseBranch: 'main',
    limits: { ...DEFAULT_LIMITS, tirionTimeoutSecs: 30, retryWaitsMs: [0, 0, 0], ...limits },
    tirion: { command: process.execPath, args: [FAKE_TIRION, '--plan', planFile] },
    now: Date.now,
    allowReadable: false,
  });
  return { tmp, root, workspaceRoot, ws, badCommit, patch, projectFile, plan, cfg, projectUrl: pathToFileURL(projectFile).href };
}
