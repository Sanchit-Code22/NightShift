// End to end on the real case-003 with a FAKE Tirion (no real Tirion is run):
// start, kill in the middle of the treat step, resume, then grade.
//   npm run e2e        (needs network once, for npm ci in a copy of the workspace)
//
// Developer-side only: to give the fake Tirion a fix, it reads the fix commit from
// answers/ and work/marked. The crew itself never sees them: it runs from a temp
// project root that has only cases/case-003.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT_ROOT } from '../src/config.js';
import { git } from '../src/util.js';
import { FAKE_TIRION } from './helpers/synthetic.js';

const CREW = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'crew.js');
const realWorkspace = join(homedir(), 'night-shift-workspaces', 'case-003');
const answers = JSON.parse(readFileSync(join(PROJECT_ROOT, 'answers', 'case-003.json'), 'utf8'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const tmp = mkdtempSync(join(tmpdir(), 'crew-e2e-'));
const root = join(tmp, 'project');
const workspaces = join(tmp, 'workspaces');
mkdirSync(join(root, 'cases'), { recursive: true });
mkdirSync(workspaces);
cpSync(join(PROJECT_ROOT, 'cases', 'case-003'), join(root, 'cases', 'case-003'), { recursive: true });
cpSync(realWorkspace, join(workspaces, 'case-003'), { recursive: true });

const patch = join(tmp, 'fix.patch');
writeFileSync(patch, git(join(PROJECT_ROOT, 'work', 'marked'), ['diff', answers.parentCommit, answers.fixCommit, '--', 'src']));
const marker = join(tmp, 'treat-started');
const plan = join(tmp, 'plan.json');
writeFileSync(plan, JSON.stringify({ countFile: join(tmp, 'count'), calls: [{ marker, sleepMs: 60_000 }, { patch, text: 'Fix: keep balanced parentheses in autolinks.' }, { text: 'No new input broke it. VERDICT: HOLDS' }] }));
const flags = [`--root=${root}`, `--workspaces=${workspaces}`, `--tirion=${FAKE_TIRION}`, '--tirion-arg=--plan', `--tirion-arg=${plan}`];
const crew = (...args) => spawnSync(process.execPath, [CREW, ...args, ...flags], { encoding: 'utf8', timeout: 1_800_000 });

console.log('prepare:', crew('prepare', 'case-003').stdout.trim());

const child = spawn(process.execPath, [CREW, 'run', 'case-003', ...flags], { detached: true, stdio: 'ignore' });
while (!existsSync(marker)) await sleep(100);
process.kill(-child.pid, 'SIGKILL');
process.kill(Number(readFileSync(marker, 'utf8')), 'SIGKILL');
console.log('killed the run in the middle of the treat step');

const runId = readdirSync(join(root, 'runs')).find((n) => n.endsWith('.jsonl')).replace('.jsonl', '');
const resumed = crew('run', '--resume', runId);
console.log('resume:', resumed.stdout.trim(), resumed.stderr.trim());
console.log('verify-log:', crew('verify-log', runId).stdout.trim());

cpSync(join(PROJECT_ROOT, 'answers'), join(root, 'answers'), { recursive: true }); // what unseal does in the morning
const graded = crew('grade', runId);
console.log(graded.stdout, graded.stderr);
console.log('report:', join(root, 'reports', 'case-003.md'));
const outcome = JSON.parse(resumed.stdout).outcome;
const passed = outcome === 'solved' && JSON.parse(graded.stdout.slice(0, graded.stdout.lastIndexOf('}') + 1)).hiddenTests.passed;
console.log(passed ? 'E2E PASS' : 'E2E FAIL');
process.exitCode = passed ? 0 : 1;
