// Small file helpers shared by the crew.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

// On Windows a virus scanner or indexer can hold the target for a moment: wait and try again.
export function renameWithRetry(from, to, { rename = renameSync, wait = pause, tries = 8 } = {}) {
  for (let n = 1; ; n++) {
    try {
      return rename(from, to);
    } catch (error) {
      if (n >= tries || !LOCKED.has(error.code)) throw error;
      wait(25 * 2 ** (n - 1));
    }
  }
}

// Write and wait until the text is really on the disk, so a power cut can not lose it. flag: 'w' or 'a'.
export function writeSynced(path, text, flag) {
  const fd = openSync(path, flag);
  try {
    writeFileSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

// Write to a temp file, then rename: a kill in the middle leaves the old file intact.
export function writeFileAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeSynced(tmp, text, 'w');
  renameWithRetry(tmp, path);
}

export function writeJsonAtomic(path, value) {
  writeFileAtomic(path, JSON.stringify(value, null, 2));
}

export function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
}

// Last n characters of a text, for short error messages.
export function tail(text, n = 600) {
  return String(text ?? '').trim().slice(-n);
}
