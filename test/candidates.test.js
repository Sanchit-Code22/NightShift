import { describe, it } from 'node:test';
import assert from 'node:assert';
import { changedSpecNames, classifyCommit, isFixSubject } from '../src/candidates.js';

const files = (...paths) => paths.map((path) => ({ status: 'M', path }));
const good = {
  subject: 'fix: a bug (#1)',
  parents: ['p'],
  files: files('src/Lexer.ts', 'test/specs/new/a.md', 'test/specs/new/a.html'),
};

describe('isFixSubject', () => {
  it('accepts fix, fix(scope) and fix!', () => {
    assert.ok(isFixSubject('fix: x'));
    assert.ok(isFixSubject('fix(cli): x'));
    assert.ok(isFixSubject('fix!: x'));
  });
  it('rejects other types', () => {
    for (const s of ['docs: x', 'perf: fix x', 'chore: fix', 'fixup', 'Fix: x']) assert.ok(!isFixSubject(s), s);
  });
});

describe('changedSpecNames', () => {
  it('returns names of md/html pairs once, ignoring deletions and other folders', () => {
    const list = [
      { status: 'A', path: 'test/specs/new/b.md' },
      { status: 'A', path: 'test/specs/new/b.html' },
      { status: 'M', path: 'test/specs/new/a.html' },
      { status: 'D', path: 'test/specs/new/gone.md' },
      { status: 'M', path: 'test/unit/Lexer.test.js' },
      { status: 'M', path: 'test/specs/redos/x.cjs' },
    ];
    assert.deepStrictEqual(changedSpecNames(list), ['a', 'b']);
  });
});

describe('classifyCommit', () => {
  it('accepts a fix touching src/ and a spec test', () => {
    assert.deepStrictEqual(classifyCommit(good), { ok: true });
  });
  it('skips merge commits', () => {
    assert.match(classifyCommit({ ...good, parents: ['a', 'b'] }).reason, /merge/);
  });
  it('rejects non-fix commits', () => {
    assert.match(classifyCommit({ ...good, subject: 'docs: x' }).reason, /not a bug fix/);
  });
  it('rejects fixes without src/ or test/ changes', () => {
    assert.match(classifyCommit({ ...good, files: files('test/specs/new/a.md') }).reason, /src\//);
    assert.match(classifyCommit({ ...good, files: files('src/a.ts') }).reason, /test\//);
  });
  it('rejects fixes with no spec test pair', () => {
    const r = classifyCommit({ ...good, files: files('src/a.ts', 'test/unit/a.test.js') });
    assert.match(r.reason, /no spec test/);
  });
  it('rejects duplicate subjects', () => {
    assert.match(classifyCommit({ ...good, duplicateSubject: true }).reason, /same subject/);
  });
});
