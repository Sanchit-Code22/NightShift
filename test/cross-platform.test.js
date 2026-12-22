// The parts that differ between Windows, macOS and Linux.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IS_WINDOWS, searchDirs } from '../src/exe.js';
import { git, run } from '../src/util.js';
import { extractTree } from '../src/verify.js';
import { auditText } from '../src/crew/audit.js';
import { renameWithRetry } from '../src/crew/files.js';
import markedProject from '../src/crew/marked-project.js';

const tmp = (name) => mkdtempSync(join(tmpdir(), name));

function makeRepo(files) {
  const repo = tmp('crew-repo-');
  git(repo, ['init', '-q', '-b', 'main']);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, ['add', '-A']);
  git(repo, ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'first']);
  return { repo, sha: git(repo, ['rev-parse', 'HEAD']).trim() };
}

describe('programs', () => {
  it('runs npm, node and git without a shell', () => {
    for (const cmd of ['npm', 'node', 'git']) {
      const r = run(cmd, ['--version']);
      assert.strictEqual(r.code, 0, `${cmd}: ${r.stderr || r.error}`);
      assert.match(r.stdout, /\d+\.\d+/);
    }
  });
  it('looks only in fixed folders outside Windows', () => {
    assert.ok(!searchDirs('git', { windows: false, env: { PATH: '/evil' } }).includes('/evil'));
  });
  it('ignores relative PATH entries on Windows', { skip: !IS_WINDOWS }, () => {
    const dirs = searchDirs('git', { windows: true, env: { PATH: String.raw`.;tools;D:\Git\cmd`, ProgramFiles: String.raw`C:\Program Files` } });
    assert.deepStrictEqual(dirs, [String.raw`C:\Program Files\Git\cmd`, String.raw`D:\Git\cmd`]);
  });
});

describe('files from git', () => {
  it('exports a commit with LF line endings and leaves the source repo alone', () => {
    const { repo, sha } = makeRepo({ 'a.md': 'one\ntwo\n', 'test/b.md': 'three\n' });
    const dest = join(tmp('crew-out-'), 'tree');
    assert.strictEqual(extractTree(repo, sha, dest).code, 0);
    assert.strictEqual(readFileSync(join(dest, 'a.md'), 'utf8'), 'one\ntwo\n');
    assert.ok(existsSync(join(dest, 'test', 'b.md')));
    assert.ok(!existsSync(`${dest}.index`));
    assert.strictEqual(git(repo, ['status', '--porcelain']), '');
  });
  it('exports only one path when asked', () => {
    const { repo, sha } = makeRepo({ 'a.md': 'one\n', 'test/b.md': 'three\n' });
    const dest = join(tmp('crew-out-'), 'tree');
    assert.strictEqual(extractTree(repo, sha, dest, 'test').code, 0);
    assert.ok(existsSync(join(dest, 'test', 'b.md')) && !existsSync(join(dest, 'a.md')));
  });
});

describe('hidden tests', () => {
  it('links node_modules and never deletes the original', () => {
    const { repo, sha } = makeRepo({ '.gitignore': 'node_modules\n', 'package.json': '{"scripts":{"build:esbuild":"node -e \\"process.exit(3)\\""}}' });
    mkdirSync(join(repo, 'node_modules', 'dep'), { recursive: true });
    writeFileSync(join(repo, 'node_modules', 'dep', 'index.js'), 'keep me');
    const result = markedProject.runHiddenTests({ ws: repo, commit: sha, hidden: [] });
    assert.match(result.detail, /build failed/); // it got past the link, to the build
    assert.strictEqual(readFileSync(join(repo, 'node_modules', 'dep', 'index.js'), 'utf8'), 'keep me');
  });
});

describe('locked files', () => {
  const failing = (times, code) => {
    let calls = 0;
    return () => {
      if (++calls <= times) throw Object.assign(new Error(code), { code });
      return calls;
    };
  };
  it('retries a file that is locked for a moment, and gives up in the end', () => {
    const wait = () => {};
    assert.strictEqual(renameWithRetry('a', 'b', { rename: failing(3, 'EPERM'), wait }), 4);
    assert.throws(() => renameWithRetry('a', 'b', { rename: failing(99, 'EBUSY'), wait }), /EBUSY/);
    assert.throws(() => renameWithRetry('a', 'b', { rename: failing(1, 'ENOENT'), wait }), /ENOENT/);
  });
});

describe('audit of Windows paths', () => {
  const workspace = String.raw`C:\Users\First Last\ws\case-001`;
  const forbidden = [String.raw`D:\proj`, String.raw`C:\Users\First Last\AppData\Local\Tirion`];
  const audit = (text) => auditText(text, { workspace, forbidden, windows: true }).map((f) => `${f.kind}:${f.detail}`);

  it('accepts the workspace in every spelling', () => {
    const path = String.raw`${workspace}\src\a.js`;
    const text = [path, JSON.stringify(path), JSON.stringify(JSON.stringify(path)), path.replaceAll('\\', '/'), '/c/Users/First Last/ws/case-001/src/a.js', path.toLowerCase()];
    for (const t of text) assert.deepStrictEqual(audit(`edited ${t} ok`), [], t);
  });
  it('flags forbidden and outside paths in every spelling', () => {
    const secret = String.raw`D:\proj\answers\case-001.json`;
    for (const t of [secret, JSON.stringify(secret), secret.replaceAll('\\', '/'), '/d/proj/answers/case-001.json', secret.toLowerCase()]) {
      assert.strictEqual(audit(`cat ${t}`).join().toLowerCase(), `forbidden-path:${secret}`.toLowerCase(), t);
    }
    assert.deepStrictEqual(audit(String.raw`cat C:\Users\First Last\AppData\Local\Tirion\config\x`).length, 1);
    assert.deepStrictEqual(audit(String.raw`type E:\other\b.txt`), [String.raw`outside-workspace:E:\other\b.txt`]);
  });
  it('accepts program folders, but not a way out of them', () => {
    for (const t of [String.raw`C:\Program Files\nodejs\node.exe`, 'C:/Program Files (x86)/x/y.exe', String.raw`C:\Windows\System32\cmd.exe`]) assert.deepStrictEqual(audit(`ran ${t}`), [], t);
    assert.strictEqual(audit(String.raw`type C:\Windows\..\secret\a.txt`).length, 1);
  });
  it('is not fooled by .. or by a folder with a similar name', () => {
    assert.match(audit(String.raw`type ${workspace}\..\case-002\a.js`)[0], /^outside-workspace:.*case-002/);
    assert.match(audit(String.raw`type ${workspace}-copy\a.js`)[0], /^outside-workspace:/);
  });
  it('does not join a path with the text after a newline', () => {
    const text = JSON.stringify(`${workspace}\\a.js\nD:\\proj\\answers`);
    assert.deepStrictEqual(audit(text), [String.raw`forbidden-path:D:\proj\answers`]);
  });
});
