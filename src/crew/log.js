// Append-only event log. Every line holds the hash of the line before it, so
// editing, removing or reordering a line is found by verifyLog().
import { existsSync, mkdirSync, readFileSync, truncateSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { writeSynced } from './files.js';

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

function isWholeLine(text) {
  try {
    return typeof JSON.parse(text).hash === 'string';
  } catch {
    return false;
  }
}

// Every whole line ends with a line end. Text after the last one is a line that a crash or power cut
// stopped halfway: take it off the file and return it. Lines before it are never touched.
function dropPartialLine(path) {
  if (!existsSync(path)) return undefined;
  const bytes = readFileSync(path);
  const end = bytes.lastIndexOf('\n') + 1;
  if (end === bytes.length) return undefined;
  const text = bytes.subarray(end).toString('utf8');
  if (isWholeLine(text)) {
    writeSynced(path, '\n', 'a');
    return undefined;
  }
  truncateSync(path, end);
  return text.replaceAll('\0', '').slice(0, 200);
}

// When a partial line was dropped, the new event says so in data.droppedPartialLine.
export function appendEvent(path, event, data = {}, now = () => new Date()) {
  const dropped = dropPartialLine(path);
  const lines = readLines(path);
  const prev = lines.length > 0 ? JSON.parse(lines.at(-1)).hash : GENESIS;
  const body = { seq: lines.length, ts: now().toISOString(), event, data: dropped === undefined ? data : { ...data, droppedPartialLine: dropped } };
  mkdirSync(dirname(path), { recursive: true });
  writeSynced(path, `${JSON.stringify({ ...body, prev, hash: hashOf(prev, body) })}\n`, 'a');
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
