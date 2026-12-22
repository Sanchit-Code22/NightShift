// Follows runs/*.jsonl (runs and shifts) and hands every newly appended line to the listeners.
// fs.watch gives speed; polling covers the file systems where it misses changes.
import { closeSync, existsSync, openSync, readSync, readdirSync, statSync, watch } from 'node:fs';
import { insideOrThrow, isRunId, isShiftId, isSupervisorId } from '../crew/ids.js';
import { parseEvents, safePath } from './data.js';

const EXT = '.jsonl';
const NEWLINE = 10;

function readFrom(path, offset, length) {
  const buffer = Buffer.alloc(length);
  const fd = openSync(path, 'r');
  try {
    return buffer.subarray(0, readSync(fd, buffer, 0, length, offset));
  } finally {
    closeSync(fd);
  }
}

export function createTail(root, { pollMs = 1000 } = {}) {
  const runsDir = insideOrThrow(root, 'runs');
  const offsets = new Map();
  const listeners = new Set();
  let watcher;

  function logs() {
    if (!existsSync(runsDir)) return [];
    return readdirSync(runsDir)
      .filter((name) => name.endsWith(EXT) && [isRunId, isShiftId, isSupervisorId].some((valid) => valid(name.slice(0, -EXT.length))))
      .map((name) => ({ runId: name.slice(0, -EXT.length), path: safePath(root, 'runs', name) }))
      .filter((log) => log.path);
  }

  // Send the complete lines after the last offset; a half-written line waits for the next look.
  function follow({ runId, path }) {
    const size = statSync(path).size;
    const offset = Math.min(offsets.get(runId) ?? 0, size);
    const chunk = size > offset ? readFrom(path, offset, size - offset) : Buffer.alloc(0);
    const complete = chunk.lastIndexOf(NEWLINE) + 1;
    offsets.set(runId, offset + complete);
    for (const entry of parseEvents(chunk.subarray(0, complete).toString('utf8'))) {
      for (const listener of listeners) listener({ runId, entry });
    }
  }

  function startWatching() {
    if (watcher || !existsSync(runsDir)) return;
    try {
      watcher = watch(runsDir, poll);
      watcher.on('error', () => {
        watcher.close();
        watcher = undefined;
      });
    } catch {
      watcher = undefined; // polling still works
    }
  }

  function poll() {
    try {
      for (const log of logs()) follow(log);
    } catch (error) {
      console.error(`event stream: ${error.message}`);
    }
  }

  for (const { runId, path } of logs()) offsets.set(runId, statSync(path).size);
  startWatching();
  const timer = setInterval(() => {
    startWatching();
    poll();
  }, pollMs);

  return {
    subscribe(listener) {
      poll(); // older lines go to the earlier listeners only
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      clearInterval(timer);
      watcher?.close();
      listeners.clear();
    },
  };
}
