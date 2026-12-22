// The marked project: how to build it, which tests are "existing" and how hidden tests run.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../util.js';
import { tail } from './files.js';

const HARNESS = join(dirname(fileURLToPath(import.meta.url)), '..', 'spec-harness.js');

function existingTests(ws) {
  const unit = readdirSync(join(ws, 'test', 'unit'))
    .filter((f) => f.endsWith('.test.js'))
    .map((f) => join('test', 'unit', f));
  return [
    ['node', '--test', 'test/run-spec-tests.js'],
    ['node', '--test', ...unit],
  ];
}

// Hidden tests: the new spec pairs (.md + .html) must all pass on the crew's fix.
// Other hidden files (such as redos tests) are listed as not run.
function runHiddenTests({ ws, commit, hidden }) {
  const base = mkdtempSync(join(tmpdir(), 'crew-grade-'));
  const dir = join(base, 'checkout');
  const modulesLink = join(dir, 'node_modules');
  try {
    run('git', ['clone', '-q', '--no-hardlinks', ws, dir]);
    run('git', ['checkout', '-q', '-f', commit], { cwd: dir });
    symlinkSync(join(ws, 'node_modules'), modulesLink, 'junction'); // the type is ignored outside Windows
    const build = run('npm', ['run', 'build:esbuild'], { cwd: dir, timeoutMs: 180_000 });
    if (build.code !== 0) return { passed: false, detail: `build failed: ${tail(build.stdout + build.stderr)}` };
    const specDir = join(base, 'specs');
    mkdirSync(specDir);
    const specs = hidden.filter((t) => t.path.startsWith('test/specs/new/'));
    for (const t of specs) writeFileSync(join(specDir, basename(t.path)), t.content);
    const r = run('node', [HARNESS, dir, specDir], { cwd: base, timeoutMs: 60_000 });
    const at = r.stdout.lastIndexOf('@@RESULTS@@');
    if (at === -1) return { passed: false, detail: `hidden tests crashed: ${tail(r.stderr || r.stdout)}` };
    const results = JSON.parse(r.stdout.slice(at + '@@RESULTS@@'.length));
    const failing = results.filter((x) => x.status !== 'pass').map((x) => `${x.name}: ${x.status}`);
    const skipped = hidden.filter((t) => !specs.includes(t)).map((t) => t.path);
    return { passed: results.length > 0 && failing.length === 0, detail: `${results.length} spec test(s), failing: ${failing.join('; ') || 'none'}; not run: ${skipped.join(', ') || 'none'}` };
  } finally {
    if (existsSync(modulesLink)) unlinkSync(modulesLink); // the link first, so the workspace's own node_modules is never followed
    rmSync(base, { recursive: true, force: true });
  }
}

export default {
  libEntry: 'lib/marked.esm.js',
  install: ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'],
  build: ['npm', 'run', 'build:esbuild'],
  existingTests,
  runHiddenTests,
};
