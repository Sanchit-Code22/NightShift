import { describe, it } from 'node:test';
import assert from 'node:assert';
import { buildAnswerJson, buildCaseJson, findLeaks } from '../src/case-files.js';

const fix = 'abcdef0123456789abcdef0123456789abcdef01';
const subject = 'fix: keep brackets intact (#4401)';
const symptom = { options: { gfm: true }, input: '# hi', expected: '<h1>hi</h1>', actual: '<p>hi</p>' };

describe('buildCaseJson', () => {
  it('contains only the symptom', () => {
    const c = buildCaseJson({ id: 'case-001', version: '1.0.0', symptom });
    assert.deepStrictEqual(Object.keys(c).sort(), [
      'actualOutput', 'call', 'comparison', 'comparisonNote', 'expectedOutput', 'id', 'input', 'options', 'project', 'summary', 'version',
    ]);
    assert.strictEqual(c.input, '# hi');
    assert.strictEqual(c.expectedOutput, '<h1>hi</h1>');
    assert.strictEqual(c.actualOutput, '<p>hi</p>');
    assert.deepStrictEqual(findLeaks(JSON.stringify(c), { fix, subject }), []);
  });
});

describe('comparison field', () => {
  it('is exact when renderExact is set', () => {
    const c = buildCaseJson({ id: 'c', version: '1', symptom: { ...symptom, options: { renderExact: true } } });
    assert.strictEqual(c.comparison, 'exact');
    assert.match(c.comparisonNote, /character for character/);
  });
  it('is html-equivalent otherwise, and says what is ignored', () => {
    for (const options of [{}, { renderExact: false }, { gfm: true }]) {
      const c = buildCaseJson({ id: 'c', version: '1', symptom: { ...symptom, options } });
      assert.strictEqual(c.comparison, 'html-equivalent');
      assert.match(c.comparisonNote, /whitespace.*ignored/);
    }
  });
});

describe('buildAnswerJson', () => {
  it('has the fix commit, changed files and hidden tests', () => {
    const a = buildAnswerJson({
      id: 'case-001', fix, parent: 'p', subject, changedFiles: ['src/a.ts'], hiddenTests: [{ path: 't', content: 'c' }],
    });
    assert.strictEqual(a.fixCommit, fix);
    assert.deepStrictEqual(a.changedFiles, ['src/a.ts']);
    assert.deepStrictEqual(a.hiddenTests, [{ path: 't', content: 'c' }]);
  });
});

describe('findLeaks', () => {
  it('detects full and short hashes, subject and PR number', () => {
    assert.ok(findLeaks(`x ${fix} y`, { fix, subject }).length > 0);
    assert.ok(findLeaks(`x ${fix.slice(0, 7)} y`, { fix, subject }).length > 0);
    assert.ok(findLeaks('fix: keep brackets intact', { fix, subject }).includes('commit subject'));
    assert.ok(findLeaks('see (#4401)', { fix, subject }).includes('pull request number'));
  });
  it('handles a very long run of spaces quickly and keeps the same result', () => {
    const spaces = ' '.repeat(200_000);
    const started = Date.now();
    assert.deepStrictEqual(findLeaks('<p>hello</p>', { fix, subject: `fix: x${spaces}(#12)${spaces}` }), []);
    assert.deepStrictEqual(findLeaks('<p>hello</p>', { fix, subject: `fix: x${spaces}` }), []);
    assert.ok(Date.now() - started < 1000);
    assert.ok(findLeaks('fix: x (#12)', { fix, subject: `fix: x ${spaces}(#12)  ` }).includes('pull request number'));
  });
  it('reports nothing for clean text', () => {
    assert.deepStrictEqual(findLeaks('<p>hello</p>', { fix, subject }), []);
  });
});
