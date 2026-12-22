import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  MARKED_PINNED_COMMIT, PROJECT_ROOT, assertOutsideProject, isInside, workspaceRoot,
} from '../src/config.js';
import { run } from '../src/util.js';

describe('workspaceRoot', () => {
  it('defaults to ~/night-shift-workspaces', () => {
    assert.strictEqual(workspaceRoot([], {}, '/home/me'), resolve('/home/me/night-shift-workspaces'));
  });
  it('uses the environment variable', () => {
    assert.strictEqual(workspaceRoot([], { NIGHT_SHIFT_WORKSPACES: '/data/ws' }, '/home/me'), resolve('/data/ws'));
  });
  it('prefers the --workspaces flag over the environment', () => {
    const root = workspaceRoot(['--workspaces=/flag/ws'], { NIGHT_SHIFT_WORKSPACES: '/data/ws' }, '/home/me');
    assert.strictEqual(root, resolve('/flag/ws'));
  });
});

describe('MARKED_PINNED_COMMIT', () => {
  it('is a full 40-character commit hash', () => {
    assert.match(MARKED_PINNED_COMMIT, /^[0-9a-f]{40}$/);
  });
});

describe('.gitignore', () => {
  const ignored = (p) => run('git', ['check-ignore', '-q', p], { cwd: PROJECT_ROOT }).code === 0;
  it('ignores .env files but not .env.example', () => {
    assert.ok(ignored('.env'));
    assert.ok(ignored('.env.local'));
    assert.ok(ignored('.env.production'));
    assert.ok(!ignored('.env.example'));
  });
  it('ignores answers/ and work/', () => {
    assert.ok(ignored('answers/case-001.json'));
    assert.ok(ignored('work/marked'));
  });
});

describe('assertOutsideProject', () => {
  it('accepts a sibling folder', () => {
    assert.doesNotThrow(() => assertOutsideProject('/home/me/ws', '/home/me/project'));
  });
  it('rejects a folder inside the project, including the project itself', () => {
    assert.throws(() => assertOutsideProject('/home/me/project/cases', '/home/me/project'));
    assert.throws(() => assertOutsideProject('/home/me/project', '/home/me/project'));
  });
  it('is not fooled by a similar prefix', () => {
    assert.ok(!isInside('/home/me/project', '/home/me/project-ws'));
  });
});
