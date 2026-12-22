import { describe, it } from 'node:test';
import assert from 'node:assert';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeArgs } from '../src/crew.js';
import { auditText } from '../src/crew/audit.js';
import { probeIndexes } from '../src/crew/bisect.js';
import { confidence } from '../src/crew/confidence.js';
import { fileOverlap } from '../src/crew/grade.js';
import { appendEvent, verifyLog } from '../src/crew/log.js';
import { assertNothingReadable, sealBytes, sealProject, sealedFiles, unsealBytes, unsealProject } from '../src/crew/seal.js';
import { replyText } from '../src/crew/steps.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'crew-unit-'));

describe('hash-chained log', () => {
  it('verifies an intact log and finds an edited, removed or reordered line', () => {
    const path = join(tmp(), 'run.jsonl');
    for (const e of ['a', 'b', 'c']) appendEvent(path, e, { n: e });
    assert.deepStrictEqual(verifyLog(path), { ok: true, lines: 3 });
    const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
    const check = (edited) => {
      const copy = join(tmp(), 'copy.jsonl');
      writeFileSync(copy, edited.join('\n') + '\n');
      return verifyLog(copy);
    };
    assert.strictEqual(check([lines[0], lines[1].replace('"b"', '"x"'), lines[2]]).line, 2);
    assert.strictEqual(check([lines[0], lines[2]]).ok, false);
    assert.strictEqual(check([lines[1], lines[0], lines[2]]).ok, false);
    assert.strictEqual(check([lines[0], lines[1]]).ok, true); // cutting the end is not visible in a chain
  });
});

describe('seal and unseal', () => {
  it('round-trips and rejects a wrong passphrase or a changed file', () => {
    const sealed = sealBytes(Buffer.from('secret'), 'pass');
    assert.strictEqual(unsealBytes(sealed, 'pass').toString(), 'secret');
    assert.throws(() => unsealBytes(sealed, 'other'), /wrong passphrase/);
    sealed[sealed.length - 1] ^= 1;
    assert.throws(() => unsealBytes(sealed, 'pass'), /wrong passphrase|changed/);
    assert.throws(() => sealBytes(Buffer.from('x'), ''), /empty passphrase/);
  });

  it('removes answers/ and work/marked, and the run guard follows', async () => {
    const root = tmp();
    mkdirSync(join(root, 'answers'));
    mkdirSync(join(root, 'work', 'marked'), { recursive: true });
    writeFileSync(join(root, 'answers', 'case-001.json'), '{"fix":"secret"}');
    assert.throws(() => assertNothingReadable(root), /answers\/ and work\/marked/);
    sealProject(root, 'pass');
    assert.ok(!existsSync(join(root, 'answers')) && !existsSync(join(root, 'work', 'marked')));
    assert.ok(!readFileSync(join(root, 'answers.sealed')).includes('secret'));
    assertNothingReadable(root);
    assert.deepStrictEqual(await unsealProject(root, 'pass'), ['case-001.json']);
    assert.strictEqual(readFileSync(join(root, 'answers', 'case-001.json'), 'utf8'), '{"fix":"secret"}');
  });

  const sealOne = (root, name, passphrase) => {
    mkdirSync(join(root, 'answers'), { recursive: true });
    writeFileSync(join(root, 'answers', name), name);
    return sealProject(root, passphrase);
  };

  it('writes each batch to the next free file and never touches an older one', async () => {
    const root = tmp();
    assert.strictEqual(sealOne(root, 'case-001.json', 'pass'), 'answers.sealed');
    const first = readFileSync(join(root, 'answers.sealed'));
    assert.strictEqual(sealOne(root, 'case-049.json', 'pass'), 'answers-2.sealed');
    assert.strictEqual(sealOne(root, 'case-170.json', 'pass'), 'answers-3.sealed');
    assert.ok(readFileSync(join(root, 'answers.sealed')).equals(first));
    assert.deepStrictEqual(sealedFiles(root), ['answers.sealed', 'answers-2.sealed', 'answers-3.sealed']);
    assert.deepStrictEqual(await unsealProject(root, 'pass'), ['case-001.json', 'case-049.json', 'case-170.json']);
    assert.strictEqual(readFileSync(join(root, 'answers', 'case-049.json'), 'utf8'), 'case-049.json');
  });

  it('asks again only for the file the passphrase does not open, three times at most', async () => {
    const root = tmp();
    sealOne(root, 'case-001.json', 'one');
    sealOne(root, 'case-049.json', 'two');
    const asked = [];
    const answers = ['no', 'two'];
    await unsealProject(root, 'one', { ask: async (name) => (asked.push(name), answers.shift()) });
    assert.deepStrictEqual(asked, ['answers-2.sealed', 'answers-2.sealed']);

    rmSync(join(root, 'answers'), { recursive: true });
    let tries = 0;
    await assert.rejects(unsealProject(root, 'one', { ask: async () => `bad${++tries}` }), /cannot unseal answers-2\.sealed: wrong passphrase/);
    assert.strictEqual(tries, 3);
    assert.ok(!existsSync(join(root, 'answers')), 'nothing is written unless every file opens');
  });

  it('refuses two sealed files that hold the same answer file, and a project with none', async () => {
    const root = tmp();
    await assert.rejects(unsealProject(root, 'pass'), /no answers\.sealed/);
    sealOne(root, 'case-001.json', 'pass');
    sealOne(root, 'case-001.json', 'pass');
    await assert.rejects(unsealProject(root, 'pass'), /case-001\.json is in both answers\.sealed and answers-2\.sealed/);
  });
});

describe('confidence', () => {
  const solved = { outcome: 'solved', fix: {}, reproduced: true, attempts: [{}], timeOfDeath: { verified: true }, secondOpinion: { verdict: 'HOLDS' } };
  it('is a fixed formula', () => {
    assert.strictEqual(confidence(solved).score, 100);
    assert.strictEqual(confidence({ ...solved, attempts: [{}, {}], secondOpinion: { verdict: 'BROKEN' } }).score, 78);
    assert.strictEqual(confidence({ ...solved, timeOfDeath: { olderThanHistory: true } }).score, 90);
    assert.strictEqual(confidence({ ...solved, outcome: 'unsolved' }).score, 0);
  });
});

describe('audit', () => {
  const ws = '/work/space/case-001';
  const text = ['reading /work/space/case-001/src/a.js', 'cat /Users/me/.tirion/config.json', 'ls /Users/me/proj/answers/case-001.json', 'npm install left-pad', 'command blocked by policy'].join('\n');
  it('flags outside reads, network commands and blocked commands', () => {
    const flags = auditText(text, { workspace: ws, forbidden: ['/Users/me/proj'], windows: false });
    const kinds = flags.map((f) => `${f.kind}:${f.detail}`);
    assert.ok(kinds.includes('forbidden-path:/Users/me/.tirion/config.json'));
    assert.ok(kinds.includes('forbidden-path:/Users/me/proj/answers/case-001.json'));
    assert.ok(kinds.some((k) => k.startsWith('network-command:npm install')));
    assert.ok(kinds.some((k) => k.startsWith('blocked:')));
    assert.ok(!kinds.some((k) => k.includes('/work/space/case-001/src')));
  });
  it('finds nothing in a clean session', () => {
    assert.deepStrictEqual(auditText('edited /work/space/case-001/src/a.js', { workspace: ws, windows: false }), []);
  });
});

describe('small helpers', () => {
  it('probes 1, 2, 4 ... and the oldest commit', () => {
    assert.deepStrictEqual(probeIndexes(10), [1, 2, 4, 8, 9]);
    assert.deepStrictEqual(probeIndexes(1), []);
    assert.deepStrictEqual(probeIndexes(2), [1]);
  });
  it('computes the file overlap without test files', () => {
    const o = fileOverlap(['src/a.js', 'src/b.js'], ['src/a.js', 'src/c.js', 'test/x.md']);
    assert.deepStrictEqual(o, { shared: ['src/a.js'], wanted: ['src/a.js', 'src/c.js'], crew: ['src/a.js', 'src/b.js'] });
  });
  it('reads result-json replies', () => {
    assert.strictEqual(replyText('{"status":"success","result":"hi"}\n'), 'hi');
    assert.strictEqual(replyText('plain text'), 'plain text');
    const real = { schema_version: 1, session_id: 'sess_1', outcome: { status: 'completed' }, exit_code: 0, exit_classification: 'success', final_text: 'ok' };
    assert.strictEqual(replyText(JSON.stringify(real)), 'ok');
    assert.strictEqual(replyText(JSON.stringify({ ...real, result: 'old' })), 'ok');
    assert.strictEqual(replyText('{"message":"m"}'), 'm');
  });
  it('accepts --resume with a space', () => {
    assert.deepStrictEqual(normalizeArgs(['run', '--resume', 'x-1', '--root=a']), ['run', '--resume=x-1', '--root=a']);
  });
});
