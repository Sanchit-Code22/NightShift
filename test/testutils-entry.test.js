// Finding the @markedjs/testutils entry file in old and new marked checkouts.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { testutilsEntry } from '../src/testutils-entry.js';

const fake = (pkg, file) => {
  const root = mkdtempSync(join(tmpdir(), 'testutils-'));
  const dir = join(root, 'node_modules', '@markedjs', 'testutils');
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  writeFileSync(join(dir, file), 'export {};');
  return { root, dir };
};

describe('testutilsEntry', () => {
  it('uses exports for the newer layout', () => {
    const { root, dir } = fake({ exports: { '.': { import: './lib/index.js' } } }, 'lib/index.js');
    assert.strictEqual(testutilsEntry(root), join(dir, 'lib', 'index.js'));
  });

  it('uses main for the older layout', () => {
    const { root, dir } = fake({ main: 'src/index.js' }, 'src/index.js');
    assert.strictEqual(testutilsEntry(root), join(dir, 'src', 'index.js'));
  });

  it('falls back to lib/index.js and rejects escaping paths', () => {
    const a = fake({}, 'lib/index.js');
    assert.strictEqual(testutilsEntry(a.root), join(a.dir, 'lib', 'index.js'));
    const b = fake({ main: '../../evil.js' }, 'lib/index.js');
    assert.throws(() => testutilsEntry(b.root), /escapes/);
  });
});
