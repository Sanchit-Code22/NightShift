// End to end on a SYNTHETIC case with a FAKE Tirion (no real Tirion is run, and the real
// answers/ are never read, so this passes whether answers/ is sealed or not):
// start, kill in the middle of the treat step, resume, then grade.
//   npm run e2e
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { killAll } from './helpers/kill.js';
import { FAKE_TIRION, makeWorld } from './helpers/synthetic.js';

const CREW = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'crew.js');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const w = await makeWorld();
const marker = join(w.tmp, 'treat-started');
const plan = w.plan([{ marker, sleepMs: 60_000 }, { patch: w.patch, text: 'Fix: restore parse.' }, { text: 'No new input broke it. VERDICT: HOLDS' }]);
const flags = [`--root=${w.root}`, `--workspaces=${w.workspaceRoot}`, `--project=${w.projectFile}`, `--tirion=${process.execPath}`, `--tirion-arg=${FAKE_TIRION}`, '--tirion-arg=--plan', `--tirion-arg=${plan}`];
const crew = (...args) => spawnSync(process.execPath, [CREW, ...args, ...flags], { encoding: 'utf8', timeout: 300_000 });

const child = spawn(process.execPath, [CREW, 'run', 'case-001', ...flags], { detached: true, stdio: 'ignore', windowsHide: true });
while (!existsSync(marker)) await sleep(100);
killAll(child.pid, Number(readFileSync(marker, 'utf8')));
console.log('killed the run in the middle of the treat step');

const runId = readdirSync(join(w.root, 'runs')).find((n) => n.endsWith('.jsonl')).replace('.jsonl', '');
const resumed = crew('run', '--resume', runId);
console.log('resume:', resumed.stdout.trim(), resumed.stderr.trim());
console.log('verify-log:', crew('verify-log', runId).stdout.trim());

// Synthetic grading data, standing in for what unseal restores in the morning.
mkdirSync(join(w.root, 'answers'), { recursive: true });
writeFileSync(join(w.root, 'answers', 'case-001.json'), JSON.stringify({ id: 'case-001', changedFiles: ['src/marked.js'], hiddenTests: [] }));
const graded = crew('grade', runId);
console.log(graded.stdout, graded.stderr);
console.log('report:', join(w.root, 'reports', 'case-001.md'));
const outcome = JSON.parse(resumed.stdout).outcome;
const passed = outcome === 'solved' && JSON.parse(graded.stdout.slice(0, graded.stdout.lastIndexOf('}') + 1)).hiddenTests.passed;
console.log(passed ? 'E2E PASS' : 'E2E FAIL');
process.exitCode = passed ? 0 : 1;
