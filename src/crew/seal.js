// seal / unseal: keep the answers out of reach while the crew runs.
// answers/ is encrypted into answers.sealed, or answers-2.sealed, answers-3.sealed ...
// when that exists: a sealed file is never overwritten (AES-256-GCM, key from a
// passphrase with scrypt). The passphrase is typed with no echo and never stored.
// work/marked holds the real fixes, so seal removes it (the case builder can clone it again).
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { insideOrThrow } from './ids.js';

const MAGIC = Buffer.from('NSEAL1');
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

const deriveKey = (passphrase, salt) => scryptSync(passphrase, salt, 32, SCRYPT);

export function sealBytes(plain, passphrase) {
  if (!passphrase) throw new Error('an empty passphrase is not allowed');
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
  cipher.setAAD(MAGIC);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}

export function unsealBytes(sealed, passphrase) {
  if (sealed.length < MAGIC.length + SALT_BYTES + IV_BYTES + TAG_BYTES || !sealed.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('this is not a sealed file');
  }
  let at = MAGIC.length;
  const salt = sealed.subarray(at, (at += SALT_BYTES));
  const iv = sealed.subarray(at, (at += IV_BYTES));
  const tag = sealed.subarray(at, (at += TAG_BYTES));
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
  decipher.setAAD(MAGIC);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(sealed.subarray(at)), decipher.final()]);
  } catch {
    throw new Error(WRONG);
  }
}

const answersDir = (root) => join(root, 'answers');
const sealedName = (n) => (n === 1 ? 'answers.sealed' : `answers-${n}.sealed`);
const SEALED = /^answers(?:-([2-9]|[1-9]\d+))?\.sealed$/;
const WRONG = 'wrong passphrase, or the sealed file was changed';
const MORE_TRIES = 3;

// The sealed files of a project, in the order they were written.
export function sealedFiles(root) {
  const number = (name) => Number(SEALED.exec(name)[1] ?? 1);
  return readdirSync(root)
    .filter((name) => SEALED.test(name))
    .sort((a, b) => number(a) - number(b));
}

// Write under the first free name and return it. The file appears whole or not at all,
// and linking fails on a name that exists, so nothing is ever overwritten.
function writeSealed(root, bytes) {
  const tmp = join(root, `.sealing-${process.pid}.tmp`);
  writeFileSync(tmp, bytes, { mode: 0o600 });
  try {
    for (let n = 1; ; n++) {
      try {
        linkSync(tmp, join(root, sealedName(n)));
        return sealedName(n);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
  } finally {
    rmSync(tmp, { force: true });
  }
}
const markedDir = (root) => join(root, 'work', 'marked');

function hasFiles(dir) {
  return existsSync(dir) && readdirSync(dir).length > 0;
}

// The crew must not start while the answers can be read.
export function assertNothingReadable(root) {
  const open = [];
  if (hasFiles(answersDir(root))) open.push('answers/');
  if (existsSync(markedDir(root))) open.push('work/marked');
  if (open.length > 0) {
    throw new Error(`refusing to start: ${open.join(' and ')} can be read. Run "seal" first.`);
  }
}

export function sealProject(root, passphrase) {
  const dir = answersDir(root);
  if (!hasFiles(dir)) throw new Error('answers/ is empty or missing: nothing to seal');
  const files = {};
  for (const name of readdirSync(dir)) files[name] = readFileSync(join(dir, name)).toString('base64');
  const name = writeSealed(root, sealBytes(Buffer.from(JSON.stringify(files)), passphrase));
  rmSync(dir, { recursive: true, force: true });
  rmSync(markedDir(root), { recursive: true, force: true });
  return name;
}

// The files inside one sealed file. After a wrong passphrase, ask() is tried up to 3 times.
async function openSealed(root, name, passphrase, ask) {
  const sealed = readFileSync(join(root, name));
  let current = passphrase;
  for (let tries = 0; ; tries++) {
    try {
      return JSON.parse(unsealBytes(sealed, current).toString());
    } catch (error) {
      if (error.message !== WRONG || !ask || tries === MORE_TRIES) throw new Error(`cannot unseal ${name}: ${error.message}`);
      current = await ask(name);
    }
  }
}

// Decrypt every sealed file into answers/. Nothing is written unless all of them open.
// ask(name) gives another passphrase for a file that the first one does not open.
export async function unsealProject(root, passphrase, { ask } = {}) {
  const names = sealedFiles(root);
  if (names.length === 0) throw new Error('there is no answers.sealed to unseal');
  const all = new Map(); // answer file name -> { from, data }
  for (const sealedIn of names) {
    for (const [name, data] of Object.entries(await openSealed(root, sealedIn, passphrase, ask))) {
      if (name !== basename(name)) throw new Error(`unsafe file name in ${sealedIn}: ${name}`);
      if (all.has(name)) throw new Error(`${name} is in both ${all.get(name).from} and ${sealedIn}; nothing was written`);
      all.set(name, { from: sealedIn, data });
    }
  }
  const dir = answersDir(root);
  mkdirSync(dir, { recursive: true });
  for (const [name, { data }] of all) writeFileSync(insideOrThrow(dir, name), Buffer.from(data, 'base64'));
  return [...all.keys()];
}

// Read a passphrase without echo. A pipe (not a terminal) gives its first line.
export async function readPassphrase(prompt, { input = process.stdin, output = process.stderr } = {}) {
  output.write(prompt);
  const chunks = [];
  if (input.isTTY) input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      input.off('data', onData);
      if (input.isTTY) input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (error) reject(error);
      else resolve(chunks.join(''));
    };
    const onData = (data) => {
      for (const ch of data.toString()) {
        if (ch === '\r' || ch === '\n') return finish();
        if (ch === '\u0003') return finish(new Error('cancelled'));
        if (ch === '\u007f') chunks.pop();
        else chunks.push(ch);
      }
    };
    input.on('data', onData);
  });
}
