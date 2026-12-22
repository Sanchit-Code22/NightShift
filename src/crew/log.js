// Append-only event log. Every line holds the hash of the line before it, so
// editing, removing or reordering a line is found by verifyLog().
import { appendFileSync, existsSync, mkdirSync, readFileSync, truncateSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

export const GENESIS = '0'.repeat(64);

function hashOf(prev, body) {
  return createHash('sha256')
    .update(prev + JSON.stringify(body))
    .digest('hex');
}

function readLines(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean);
}

// A kill in the middle of a write can leave half a line without its newline. It was never
// an entry, so it is cut off before the next one is appended.
function dropTornLine(path) {
  if (!existsSync(path)) return;
  const bytes = readFileSync(path);
  const complete = bytes.lastIndexOf(10) + 1;
  if (complete < bytes.length) truncateSync(path, complete);
}

export function appendEvent(path, event, data = {}, now = () => new Date()) {
  dropTornLine(path);
  const lines = readLines(path);
  const prev = lines.length > 0 ? JSON.parse(lines.at(-1)).hash : GENESIS;
  const body = { seq: lines.length, ts: now().toISOString(), event, data };
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, JSON.stringify({ ...body, prev, hash: hashOf(prev, body) }) + '\n');
}

// Returns { ok, lines } or { ok: false, line, error }. Line numbers start at 1.
export function verifyLog(path) {
  const lines = readLines(path);
  let prev = GENESIS;
  for (const [i, text] of lines.entries()) {
    let entry;
    try {
      entry = JSON.parse(text);
    } catch {
      return { ok: false, line: i + 1, error: 'line is not valid JSON' };
    }
    const { seq, ts, event, data } = entry;
    if (seq !== i) return { ok: false, line: i + 1, error: `seq is ${seq}, expected ${i}` };
    if (entry.prev !== prev) return { ok: false, line: i + 1, error: 'prev hash does not match the line before' };
    if (entry.hash !== hashOf(prev, { seq, ts, event, data })) {
      return { ok: false, line: i + 1, error: 'hash does not match the content of the line' };
    }
    prev = entry.hash;
  }
  return { ok: true, lines: lines.length };
}
