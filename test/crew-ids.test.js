import { describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { assertCaseId, assertRunId, insideOrThrow, isInsideDir, workspacePath } from '../src/crew/ids.js';
import { reproOnce, writeRepro } from '../src/crew/project.js';
import { resolveExe } from '../src/exe.js';

describe('id validation', () => {
  it('accepts case and run ids and rejects everything else', () => {
    assert.strictEqual(assertCaseId('case-003'), 'case-003');
    assert.strictEqual(assertRunId('case-003-20260101123456'), 'case-003-20260101123456');
    for (const bad of ['', 'case-3', 'case-0031', '../case-001', 'case-001/..', 'case-001\n', '/etc', undefined, 5]) {
      assert.throws(() => assertCaseId(bad), /invalid case id/);
    }
    for (const bad of ['case-003', 'case-003-2026', '../case-003-20260101123456', 'case-003-20260101123456/x', 'case-003-20260101123456\n']) {
      assert.throws(() => assertRunId(bad), /invalid run id/);
    }
  });
});

describe('inside-workspace check', () => {
  const root = mkdtempSync(join(tmpdir(), 'crew-ids-'));
  it('builds a workspace path directly inside the root', () => {
    assert.strictEqual(workspacePath(root, 'case-001'), join(root, 'case-001'));
    assert.throws(() => workspacePath(root, '../case-001'), /invalid case id/);
    assert.throws(() => workspacePath(root, '/tmp'), /invalid case id/);
  });
  it('rejects paths that leave the base', () => {
    assert.ok(isInsideDir(root, join(root, 'a', 'b')));
    assert.ok(!isInsideDir(root, join(root, '..', 'x')));
    assert.ok(!isInsideDir(root, '/etc/passwd'));
    assert.strictEqual(insideOrThrow(root, '.crew/repro.mjs'), join(root, '.crew', 'repro.mjs'));
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', '.', '']) assert.throws(() => insideOrThrow(root, bad), /outside/);
  });
  it('writeRepro and reproOnce refuse a libEntry outside the workspace', () => {
    const ws = join(root, 'case-001');
    const victim = join(root, 'victim.txt');
    assert.throws(() => reproOnce({ libEntry: '../victim.txt', build: ['node', '-e', '0'] }, ws, {}), /outside/);
    assert.ok(!existsSync(victim));
    assert.throws(() => writeRepro(ws, { libEntry: '/etc/passwd' }, {}), /outside/);
  });
});

describe('absolute executables', () => {
  it('resolves git to an absolute path and rejects unknown programs', () => {
    assert.ok(isAbsolute(resolveExe('git')));
    assert.strictEqual(resolveExe('node'), process.execPath);
    assert.throws(() => resolveExe('no-such-program-xyz'), /cannot find/);
  });
});
