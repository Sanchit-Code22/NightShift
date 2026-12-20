import { describe, it } from 'node:test';
import assert from 'node:assert';
import { judgeNewTests } from '../src/verify.js';

const r = (status, extra = {}) => ({ name: 't', status, ...extra });

describe('judgeNewTests', () => {
  it('keeps a case that fails by mismatch before and passes after', () => {
    const v = judgeNewTests([r('mismatch', { actual: 'x' })], [r('pass')]);
    assert.ok(v.ok);
    assert.strictEqual(v.symptom.actual, 'x');
  });
  it('rejects tests that crash on the parent', () => {
    const v = judgeNewTests([r('error', { error: 'TypeError' })], [r('pass')]);
    assert.ok(!v.ok);
    assert.match(v.reason, /did not fail on an output mismatch/);
  });
  it('rejects timeouts (reported as errors)', () => {
    const v = judgeNewTests([r('error', { error: 'took too long: 2s' })], [r('pass')]);
    assert.ok(!v.ok);
  });
  it('rejects tests that already pass on the parent', () => {
    assert.match(judgeNewTests([r('pass')], [r('pass')]).reason, /already pass/);
  });
  it('rejects tests that still fail on the fix', () => {
    assert.match(judgeNewTests([r('mismatch')], [r('mismatch')]).reason, /do not pass on the fix/);
  });
  it('rejects an empty test list', () => {
    assert.ok(!judgeNewTests([], []).ok);
  });
});
