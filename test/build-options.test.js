// The case builder's flags, its append mode and its crew repro check. The builder itself
// is run on a tiny fake "marked" in a temporary project, so nothing is downloaded.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { caseId, parseBuildOptions } from '../src/build-options.js';
import { crewRepro } from '../src/verify.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

describe('builder options', () => {
  it('behaves as before without flags', () => {
    assert.deepStrictEqual(parseBuildOptions([], ['case-001', 'case-047']), { append: false, since: '2026-01-01', until: '2027-01-01', max: 3, start: 1, rejectedName: 'rejected.json' });
  });

  it('appends after the highest case', () => {
    const o = parseBuildOptions(['--append', '--since=2023-01-01', '--until=2026-01-01', '--max=120'], ['case-002', 'case-048', 'notes']);
    assert.deepStrictEqual([o.start, o.max, o.rejectedName], [49, 120, 'rejected-2023-01-01-2026-01-01.json']);
    assert.strictEqual(parseBuildOptions(['--append', '--start=100'], ['case-048']).start, 100);
    assert.strictEqual(caseId(49), 'case-049');
  });

  it('refuses bad dates, bad numbers and a start that would overwrite', () => {
    for (const flag of ['--since=2023-1-1', '--until=2023-02-30', '--since=../x', '--since=']) {
      assert.throws(() => parseBuildOptions([flag], []), /YYYY-MM-DD/, flag);
    }
    assert.throws(() => parseBuildOptions(['--since=2027-01-01'], []), /before --until/);
    for (const flag of ['--start=0', '--start=1000', '--start=x']) assert.throws(() => parseBuildOptions([flag], []), /1 to 999/);
    assert.throws(() => parseBuildOptions(['--append'], ['case-999']), /1 to 999/);
    assert.throws(() => parseBuildOptions(['--append', '--start=48'], ['case-048']), /overwrite/);
  });
});

describe('append mode on a repository that cannot be built', () => {
  it('keeps cases and answers, and rejects each commit with a reason', () => {
    const root = mkdtempSync(join(tmpdir(), 'builder-'));
    cpSync(SRC, join(root, 'src'), { recursive: true });
    write(join(root, 'package.json'), '{"type":"module"}');
    write(join(root, 'cases', 'case-001', 'case.json'), '{}');
    write(join(root, 'answers', 'case-001.json'), 'keep me');
    const repo = join(root, 'work', 'marked');
    const gitRun = (...args) => assert.strictEqual(spawnSync('git', args, { cwd: repo, env: { ...process.env, GIT_COMMITTER_DATE: '2024-05-05T12:00:00Z' } }).status, 0, args.join(' '));
    mkdirSync(repo, { recursive: true });
    gitRun('init', '-q', '-b', 'main');
    const commit = (message) => {
      gitRun('add', '-A');
      gitRun('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', message);
    };
    write(join(repo, 'package.json'), '{"name":"x","version":"1.0.0"}');
    commit('initial');
    write(join(repo, 'src', 'a.js'), 'x');
    write(join(repo, 'test', 'specs', 'new', 'a.md'), 'x');
    write(join(repo, 'test', 'specs', 'new', 'a.html'), 'x');
    commit('fix: a thing');
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).stdout.trim();
    const config = join(root, 'src', 'config.js');
    write(config, readFileSync(config, 'utf8').replace(/MARKED_PINNED_COMMIT = '[0-9a-f]{40}'/, `MARKED_PINNED_COMMIT = '${head}'`));

    const r = spawnSync(process.execPath, [join(root, 'src', 'build-cases.js'), '--append', '--since=2023-01-01', '--until=2026-01-01', `--workspaces=${root}-ws`], { encoding: 'utf8', timeout: 120_000 });
    assert.strictEqual(r.status, 0, r.stderr);
    const rejected = JSON.parse(readFileSync(join(root, 'answers', 'rejected-2023-01-01-2026-01-01.json'), 'utf8'));
    assert.deepStrictEqual(rejected.map((x) => x.subject), ['fix: a thing', 'initial']);
    assert.match(rejected[0].reason, /npm ci failed/);
    assert.strictEqual(readFileSync(join(root, 'answers', 'case-001.json'), 'utf8'), 'keep me');
    assert.deepStrictEqual(readdirSync(join(root, 'cases')), ['case-001']);
    assert.ok(!existsSync(join(`${root}-ws`, 'case-002')));
  });
});

describe("the builder's use of the crew repro test", () => {
  it('tells a failing checkout from a fixed one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'repro-'));
    write(join(dir, 'lib', 'marked.esm.js'), 'export class Marked { parse(input) { return `<p>${input}</p>`; } }\n');
    assert.strictEqual(crewRepro(dir, { options: {}, input: 'a', expected: '<p>a</p>\n' }), 0);
    assert.strictEqual(crewRepro(dir, { options: {}, input: 'a', expected: '<p>b</p>\n' }), 1);
  });
});
