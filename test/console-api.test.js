// The console's API, on a random port over a temporary root with one synthetic run.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { appendEvent } from '../src/crew/log.js';
import { createConsoleServer, HOST } from '../src/ui/server.js';

const RUN = 'case-001-20260101000000';
const SECRET = 'SECRET-ANSWER';
let root;
let port;
let close;

function write(path, text) {
  const full = join(root, path);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, text);
}

const log = (event, data) => appendEvent(join(root, 'runs', `${RUN}.jsonl`), event, data);

before(async () => {
  root = mkdtempSync(join(tmpdir(), 'console-'));
  write('answers/case-001.json', JSON.stringify({ fix: SECRET }));
  write('answers.sealed', SECRET);
  write('cases/case-001/case.json', JSON.stringify({ id: 'case-001', summary: 'it breaks', comparison: 'exact', input: 'x', fixCommit: SECRET }));
  write(`runs/${RUN}/state.json`, JSON.stringify({ runId: RUN, caseId: 'case-001', finished: true, outcome: 'solved', reproduced: true, carriedMs: 4000, tirionRuns: 2, attempts: [{}], fix: { commit: 'abc', changedFiles: [] } }));
  write('reports/case-001.md', `# Report: case-001\n\nRun: ${RUN}\n`);
  log('run.started', { runId: RUN });
  log('step.started', { step: 'treat-1' });
  log('step.finished', { step: 'treat-1', ms: 5 });
  log('run.finished', { outcome: 'solved' });
  const app = createConsoleServer({ root, pollMs: 25, heartbeatMs: 40 });
  close = app.close;
  await new Promise((resolve) => app.server.listen(0, HOST, resolve));
  port = app.server.address().port;
});

after(async () => {
  await close();
  rmSync(root, { recursive: true, force: true });
});

// http.request sends the path as written; fetch would clean up "..".
function get(path, { method = 'GET', headers } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: HOST, port, path, method, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.on('error', reject);
    req.end();
  });
}

const getJson = async (path) => JSON.parse((await get(path)).body);

test('lists runs with outcome, steps, confidence and log check', async () => {
  const [run] = await getJson('/api/runs');
  assert.equal(run.runId, RUN);
  assert.equal(run.caseId, 'case-001');
  assert.equal(run.outcome, 'solved');
  assert.equal(run.tirionRuns, 2);
  assert.equal(run.confidence, 65);
  assert.equal(run.log.ok, true);
  assert.equal(run.attempts, 1);
  assert.equal(run.updatedAt, run.finishedAt);
  assert.deepEqual(run.limits, { wallMs: 1_800_000, tirionRuns: 4 });
  assert.deepEqual(
    run.steps.map((s) => s.status),
    ['skipped', 'skipped', 'skipped', 'done', 'skipped', 'skipped', 'skipped'],
  );
});

test('gives the detail, the cases and the night totals', async () => {
  const detail = await getJson(`/api/runs/${RUN}`);
  assert.equal(detail.state.outcome, 'solved');
  assert.equal(detail.events.length, 4);
  assert.match(detail.report, /Report: case-001/);
  assert.equal(detail.confidence.parts.length, 5);
  assert.deepEqual(await getJson('/api/cases'), [{ id: 'case-001', summary: 'it breaks', comparison: 'exact' }]);
  const summary = await getJson('/api/summary');
  assert.equal(summary.solved, 1);
  assert.equal(summary.totalMs, 4000);
  assert.equal(summary.tirionRuns, 2);
});

test('serves the page with fixed content types', async () => {
  for (const [path, type] of [['/', /text\/html/], ['/app.css', /text\/css/], ['/favicon.svg', /image\/svg/], ['/js/main.js', /text\/javascript/], ['/js/theme.js', /text\/javascript/], ['/js/waterfall.js', /text\/javascript/], ['/js/shiftsky.js', /text\/javascript/], ['/js/sky.js', /text\/javascript/]]) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.match(res.type, type);
  }
});

test('refuses path traversal and unknown routes', async () => {
  const paths = [
    '/api/runs/..',
    '/api/runs/%2e%2e',
    '/api/runs/%2e%2e%2fanswers%2fcase-001.json',
    '/api/runs/../../answers.sealed',
    `/api/runs/${RUN}%2f..`,
    '/api/runs/%zz',
    '/../server.js',
    '/%2e%2e/server.js',
    '/js/../../server.js',
    '/js/%2e%2e%2f%2e%2e%2fserver.js',
    '/answers/case-001.json',
    '/answers.sealed',
    '/api/answers',
    '/api/runs/case-001-20990101000000',
  ];
  for (const path of paths) {
    const res = await get(path);
    assert.ok([400, 404].includes(res.status), `${path} gave ${res.status}`);
    assert.ok(!res.body.includes(SECRET), path);
  }
});

// Windows lets only some accounts create links to files. Without that right there is no link to test.
function canLink() {
  const dir = mkdtempSync(join(tmpdir(), 'link-'));
  writeFileSync(join(dir, 'target'), '');
  try {
    symlinkSync(join(dir, 'target'), join(dir, 'link'));
    return true;
  } catch (error) {
    if (error.code === 'EPERM') return false;
    throw error;
  }
}
const linksWork = canLink();

test('never serves answers, not even through a link', { skip: !linksWork && 'this account cannot create links' }, async () => {
  symlinkSync(join(root, 'answers', 'case-001.json'), join(root, 'reports', 'case-002.md'));
  mkdirSync(join(root, 'cases', 'case-002'));
  symlinkSync(join(root, 'answers', 'case-001.json'), join(root, 'cases', 'case-002', 'case.json'));
  const linked = 'case-002-20260101000000';
  symlinkSync(join(root, 'answers', 'case-001.json'), join(root, 'runs', `${linked}.jsonl`));
  for (const path of ['/api/runs', '/api/cases', '/api/summary', `/api/runs/${RUN}`, `/api/runs/${linked}`]) {
    assert.ok(!(await get(path)).body.includes(SECRET), path);
  }
});

test('is read-only, local only and hides errors', async (t) => {
  assert.equal((await get('/api/runs', { method: 'POST' })).status, 405);
  assert.equal((await get('/api/runs', { headers: { host: 'evil.example' } })).status, 403);
  t.mock.method(console, 'error', () => {});
  mkdirSync(join(root, 'reports', 'case-003.md'));
  const broken = 'case-003-20260101000000';
  write(`runs/${broken}/state.json`, '{}');
  const res = await get(`/api/runs/${broken}`);
  assert.equal(res.status, 500);
  assert.deepEqual(JSON.parse(res.body), { error: 'internal error' });
});

test('serves the crew figures and only the reply of a saved Tirion call', async () => {
  write(`runs/${RUN}/tirion/01-treat.json`, JSON.stringify({ role: 'treat', stdout: JSON.stringify({ final_text: 'I fixed it.' }), stderr: SECRET }));
  write(`runs/${RUN}/tirion/notes.json`, JSON.stringify({ stdout: SECRET }));
  if (linksWork) symlinkSync(join(root, 'answers', 'case-001.json'), join(root, 'runs', RUN, 'tirion', '02-treat.json'));
  assert.deepEqual(await getJson(`/api/runs/${RUN}/tirion`), [{ run: 1, role: 'treat', reply: 'I fixed it.' }]);
  assert.equal((await get('/api/runs/case-001-20990101000000/tirion')).status, 404);
  assert.equal((await get('/api/runs/%2e%2e/tirion')).status, 400);
  assert.equal((await get(`/api/runs/${RUN}/tirion/01-treat.json`)).status, 404);
  const stats = await getJson('/api/crew');
  assert.equal(stats.length, 8);
  assert.equal(stats.find((s) => s.id === 'surgeon').cases, 1);
});

test('serves shift logs and checks their ids like run ids', async () => {
  const shiftId = 'shift-20260101000000';
  appendEvent(join(root, 'runs', `${shiftId}.jsonl`), 'shift.started', { cases: 1 });
  const { shifts: [shift] } = await getJson('/api/shifts');
  assert.deepEqual([shift.shiftId, shift.events[0].event, shift.log.ok], [shiftId, 'shift.started', true]);
  assert.equal((await getJson(`/api/shifts/${shiftId}`)).shiftId, shiftId);
  assert.equal((await get('/api/shifts/shift-20990101000000')).status, 404);
  for (const bad of ['%2e%2e', 'shift-1', RUN, `${shiftId}%2f..`]) assert.equal((await get(`/api/shifts/${bad}`)).status, 400, bad);
  assert.equal((await get(`/api/runs/${shiftId}`)).status, 400);
  assert.equal((await getJson('/api/runs')).some((r) => r.runId === shiftId), false);
});

test('lists supervised shifts as drills, with their kills and resumes only', async () => {
  const id = 'supervisor-20260101000000';
  const path = join(root, 'runs', `${id}.jsonl`);
  appendEvent(path, 'drill.armed', { times: [] });
  appendEvent(path, 'drill.kill', { runId: RUN, step: 'treat-1' });
  appendEvent(path, 'drill.resumed', { runId: RUN, step: 'treat-1' });
  const { drills: [drill] } = await getJson('/api/shifts');
  assert.deepEqual([drill.drillId, drill.log.ok, drill.events.map((e) => e.event)], [id, true, ['drill.kill', 'drill.resumed']]);
  assert.equal((await getJson(`/api/shifts/${id}`)).events.length, 3);
  assert.equal((await get('/api/shifts/supervisor-20990101000000')).status, 404);
  for (const bad of ['supervisor-1', `${id}%2f..`, 'supervisor-..']) assert.equal((await get(`/api/shifts/${bad}`)).status, 400, bad);
  assert.equal((await getJson('/api/runs')).some((r) => r.runId === id), false);
});

test('/api/stream sends an appended event and heartbeats', async () => {
  const controller = new AbortController();
  const response = await fetch(`http://${HOST}:${port}/api/stream`, { signal: controller.signal });
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  log('report.written', { outcome: 'appended-now' });
  let seen = '';
  const decoder = new TextDecoder();
  for await (const chunk of response.body) {
    seen += decoder.decode(chunk, { stream: true });
    if (seen.includes('appended-now') && seen.includes('event: heartbeat')) break;
  }
  controller.abort();
  const data = seen.split('\n').find((l) => l.startsWith('data: {"runId"'));
  assert.equal(JSON.parse(data.slice('data: '.length)).entry.event, 'report.written');
  assert.ok(!seen.includes('run.started'), 'old lines are not sent again');
});
