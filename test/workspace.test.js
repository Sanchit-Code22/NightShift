import { after, before, describe, it } from 'node:test';
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '../src/util.js';
import { listCommits } from '../src/candidates.js';
import {
  assertHiddenTestsAbsent, assertNoLaterHistory, createWorkspace, laterCommits,
} from '../src/workspace.js';

// A tiny source repo with 3 commits: old -> parent -> fix.
let tmp;
let repo;
let shas;

function commit(file, content, msg) {
  writeFileSync(join(repo, file), content);
  git(repo, ['add', '-A']);
  git(repo, ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', msg]);
  return git(repo, ['rev-parse', 'HEAD']).trim();
}

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'ns-ws-test-'));
  repo = join(tmp, 'src-repo');
  mkdirSync(repo);
  git(repo, ['init', '-q', '-b', 'master']);
  const old = commit('a.txt', '1', 'old');
  const parent = commit('a.txt', '2', 'parent');
  const fix = commit('b.txt', 'new test', 'fix: thing');
  git(repo, ['tag', 'v1']);
  shas = { old, parent, fix };
});

after(() => rmSync(tmp, { recursive: true, force: true }));

describe('createWorkspace', () => {
  it('keeps older history, drops everything later', () => {
    const dest = join(tmp, 'case-001');
    createWorkspace({ repo, parent: shas.parent, dest });
    assert.strictEqual(git(dest, ['rev-parse', 'HEAD']).trim(), shas.parent);
    assert.strictEqual(git(dest, ['rev-list', '--all']).trim().split('\n').length, 2);
    assert.ok(git(dest, ['cat-file', '-t', shas.old]).startsWith('commit'));
    assert.ok(!existsSync(join(dest, 'b.txt')));
    assertNoLaterHistory(dest, laterCommits(repo, shas.parent));
    assert.throws(() => git(dest, ['cat-file', '-e', shas.fix]));
  });

  it('detects a workspace that contains later history', () => {
    const dest = join(tmp, 'case-002');
    createWorkspace({ repo, parent: shas.fix, dest }); // wrongly created from the fix
    assert.throws(() => assertNoLaterHistory(dest, laterCommits(repo, shas.parent)), /later commits/);
  });

  it('refuses to overwrite a folder that is not a workspace', () => {
    const dest = join(tmp, 'precious');
    mkdirSync(dest);
    assert.throws(() => createWorkspace({ repo, parent: shas.parent, dest }), /refusing/);
  });
});

describe('listCommits with a pinned commit', () => {
  it('ignores commits newer than the pin', () => {
    const all = listCommits(repo, '2000-01-01', '2030-01-01', shas.fix);
    const pinned = listCommits(repo, '2000-01-01', '2030-01-01', shas.parent);
    assert.strictEqual(all.length, 3);
    assert.deepStrictEqual(pinned.map((c) => c.hash), [shas.parent, shas.old]);
  });
});

describe('assertNoLaterHistory failures', () => {
  it('throws when the git command itself fails (not a repository)', () => {
    const notRepo = mkdtempSync(join(tmpdir(), 'ns-notrepo-'));
    try {
      assert.throws(() => assertNoLaterHistory(notRepo, [shas.fix]), /git cat-file failed/);
    } finally {
      rmSync(notRepo, { recursive: true, force: true });
    }
  });
});

describe('assertHiddenTestsAbsent', () => {
  it('passes when the hidden file is missing or different, fails when present', () => {
    const dest = join(tmp, 'case-001');
    assertHiddenTestsAbsent(dest, [{ path: 'b.txt', content: 'new test' }]);
    assertHiddenTestsAbsent(dest, [{ path: 'a.txt', content: 'other' }]);
    assert.throws(() => assertHiddenTestsAbsent(dest, [{ path: 'a.txt', content: '2' }]), /visible/);
  });
});
