#!/usr/bin/env node
// Night Shift Console: a read-only web view of the crew, for this computer only.
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isRunId, isShiftId, isSupervisorId } from '../crew/ids.js';
import { checkEvidence, drillDetail, listCases, listDrills, listRuns, listShifts, nightSummary, runDetail, runTranscripts, safePath, shiftDetail, teamStats } from './data.js';
import { createTail } from './stream.js';

export const HOST = '127.0.0.1';
export const PORT = 4317;

const UI_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(UI_DIR, '..', '..');

const CONTENT_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
]);
const STATIC_PATH = /^\/(?:[\w-]+\.(?:html|css|svg)|js\/[\w-]+\.js)$/;

const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function sendJson(res, status, value) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

const notFound = (res) => sendJson(res, 404, { error: 'not found' });

function sendStatic(res, path) {
  const name = path === '/' ? '/index.html' : path;
  const file = STATIC_PATH.test(name) ? safePath(UI_DIR, 'public', name.slice(1)) : undefined;
  if (!file) {
    notFound(res);
    return;
  }
  res.writeHead(200, { ...HEADERS, 'Content-Type': CONTENT_TYPES.get(extname(name)) });
  createReadStream(file).pipe(res);
}

function sendRun(res, root, segment, read, [valid, name] = [isRunId, 'run']) {
  let id;
  try {
    id = decodeURIComponent(segment);
  } catch {
    id = undefined;
  }
  if (!valid(id)) {
    sendJson(res, 400, { error: `invalid ${name} id` });
    return;
  }
  const detail = read(root, id);
  if (detail) sendJson(res, 200, detail);
  else notFound(res);
}

function openStream(res, tail, heartbeatMs) {
  res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
  res.write('retry: 2000\n\n');
  const unsubscribe = tail.subscribe((message) => res.write(`data: ${JSON.stringify(message)}\n\n`));
  const heartbeat = setInterval(() => res.write('event: heartbeat\ndata: {}\n\n'), heartbeatMs);
  res.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
}

// A page on another site can point its own name at 127.0.0.1; only our names are answered.
function isLocalHost(req) {
  const port = req.socket.localPort;
  return [`${HOST}:${port}`, `localhost:${port}`].includes(req.headers.host);
}

const LISTS = new Map([
  ['/api/runs', listRuns],
  ['/api/cases', listCases],
  ['/api/summary', nightSummary],
  ['/api/crew', teamStats],
  ['/api/verify', checkEvidence],
  ['/api/shifts', (root) => ({ shifts: listShifts(root), drills: listDrills(root) })],
]);

// /api/shifts/<id> serves a shift log or the log of a supervised shift.
const isNightLogId = (id) => isShiftId(id) || isSupervisorId(id);
const nightLog = (root, id) => (isShiftId(id) ? shiftDetail(root, id) : drillDetail(root, id));

function route(req, res, { root, tail, heartbeatMs }) {
  const path = req.url.split('?', 1)[0];
  const run = /^\/api\/runs\/([^/]+)(\/tirion)?$/.exec(path);
  const shift = /^\/api\/shifts\/([^/]+)$/.exec(path);
  if (!isLocalHost(req)) sendJson(res, 403, { error: 'forbidden host' });
  else if (req.method !== 'GET') sendJson(res, 405, { error: 'read-only: only GET is allowed' });
  else if (LISTS.has(path)) sendJson(res, 200, LISTS.get(path)(root));
  else if (path === '/api/stream') openStream(res, tail, heartbeatMs);
  else if (run) sendRun(res, root, run[1], run[2] ? runTranscripts : runDetail);
  else if (shift) sendRun(res, root, shift[1], nightLog, [isNightLogId, 'shift']);
  else sendStatic(res, path);
}

export function createConsoleServer({ root = PROJECT_ROOT, heartbeatMs = 15_000, pollMs = 1000 } = {}) {
  const tail = createTail(root, { pollMs });
  const server = createServer((req, res) => {
    try {
      route(req, res, { root, tail, heartbeatMs });
    } catch (error) {
      console.error(error);
      if (res.headersSent) res.end();
      else sendJson(res, 500, { error: 'internal error' });
    }
  });
  server.on('close', () => tail.close());
  const close = () =>
    new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  return { server, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server } = createConsoleServer();
  server.listen(PORT, HOST, () => console.log(`Night Shift Console: http://${HOST}:${PORT}`));
}
