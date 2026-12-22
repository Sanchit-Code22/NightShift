// Step 6: make a copy of the project at the parent commit, with older history
// only. Nothing after the parent may exist inside it.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { git, run } from './util.js';

// Every commit in the source repo that is NOT an ancestor of the parent.
export function laterCommits(repo, parent) {
  return git(repo, ['rev-list', '--all', `^${parent}`]).split('\n').filter(Boolean);
}

// Create dest as a fresh git repo. We fetch only the parent commit, so git
// copies the parent and its ancestors and nothing else.
export function createWorkspace({ repo, parent, dest }) {
  dest = resolve(dest);
  // Only ever delete a folder that is a previous workspace of ours.
  if (existsSync(dest)) {
    if (!basename(dest).startsWith('case-') || !existsSync(join(dest, '.git'))) {
      throw new Error(`${dest} exists and is not a previous workspace; refusing to overwrite it`);
    }
    rmSync(dest, { recursive: true, force: true });
  }
  mkdirSync(dest, { recursive: true });
  git(dest, ['init', '-q', '-b', 'main']);
  // Tirion runs plain git here: keep its line endings the same as ours.
  git(dest, ['config', 'core.autocrlf', 'false']);
  git(dest, ['config', 'core.eol', 'lf']);
  git(dest, ['fetch', '-q', '--no-tags', resolve(repo), parent]);
  git(dest, ['checkout', '-q', '-B', 'main', 'FETCH_HEAD']);
  rmSync(join(dest, '.git', 'FETCH_HEAD'), { force: true });
  git(dest, ['reflog', 'expire', '--expire=now', '--all']);
  git(dest, ['gc', '-q', '--prune=now']);
}

// Throws if the workspace holds any commit that came after the parent, or has
// a remote that could fetch one.
export function assertNoLaterHistory(dest, later) {
  const r = run('git', ['cat-file', '--batch-check'], { cwd: dest, input: later.join('\n') + '\n' });
  if (r.code !== 0) throw new Error(`git cat-file failed in ${dest}: ${r.stderr.trim() || r.error}`);
  const present = r.stdout.split('\n').filter((l) => l && !l.endsWith(' missing'));
  if (present.length > 0) throw new Error(`workspace contains later commits: ${present.slice(0, 3).join(', ')}`);
  if (git(dest, ['remote']).trim() !== '') throw new Error('workspace has a git remote');
  if (git(dest, ['tag']).trim() !== '') throw new Error('workspace has tags');
}

// Throws if a hidden test file is present in the workspace exactly as the fix
// has it. (An older version of a changed file is fine.)
export function assertHiddenTestsAbsent(dest, hiddenTests) {
  for (const t of hiddenTests) {
    const p = join(dest, t.path);
    if (existsSync(p) && readFileSync(p, 'utf8') === t.content) {
      throw new Error(`hidden test ${t.path} is visible in the workspace`);
    }
  }
}
