#!/usr/bin/env node
// A fake Tirion for tests. It costs nothing and does what a plan file says.
//   --plan FILE   { "countFile": PATH, "calls": [ { "patch": PATH, "text": "...", "marker": PATH, "sleepMs": N, "edit": "file",
//     "replaces": [ { file, from, to } ], "writes": [ { file, text } ], "exit": N, "stderr": "...",
//     "permissions": {...} } ] }
// Call number n (counted in countFile) uses calls[n], the last entry repeats.
// It also takes the real Tirion flags (--prompt, --cd, --format ...), and answers in result-json.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveExe } from '../../src/exe.js';

const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(name) + 1];
const plan = JSON.parse(readFileSync(arg('--plan'), 'utf8'));
const cd = arg('--cd');
const prompt = arg('--prompt');

process.stdin.resume(); // the supervisor writes the task to stdin
const n = existsSync(plan.countFile) ? readFileSync(plan.countFile, 'utf8').split('\n').filter(Boolean).length : 0;
appendFileSync(plan.countFile, `${prompt.split('\n')[0]}\n`);
writeFileSync(`${plan.countFile}.args`, JSON.stringify(args));
writeFileSync(`${plan.countFile}.env`, JSON.stringify({ USER: process.env.USER ?? null, LOGNAME: process.env.LOGNAME ?? null, SECRET: process.env.CREW_TEST_SECRET ?? null }));
writeFileSync(`${plan.countFile}.names`, JSON.stringify(Object.keys(process.env)));
const call = plan.calls[Math.min(n, plan.calls.length - 1)];

if (call.marker) writeFileSync(call.marker, String(process.pid));
if (call.sleepMs) await new Promise((resolve) => setTimeout(resolve, call.sleepMs));
if (call.patch) {
  const r = spawnSync(resolveExe('git'), ['apply', call.patch], { cwd: cd, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr);
    process.exit(1);
  }
}
if (call.edit) appendFileSync(`${cd}/${call.edit}`, '// edited by the fake second opinion\n');
for (const { file, from, to } of call.replaces ?? []) {
  writeFileSync(`${cd}/${file}`, readFileSync(`${cd}/${file}`, 'utf8').replace(from, to));
}
for (const { file, text } of call.writes ?? []) {
  mkdirSync(dirname(`${cd}/${file}`), { recursive: true });
  writeFileSync(`${cd}/${file}`, text);
}
const permissions = call.permissions ? { permissions: call.permissions } : {};
if (call.exit) {
  console.log(JSON.stringify({ schema_version: 1, exit_code: call.exit, ...permissions }));
  console.error(call.stderr ?? 'failed');
  process.exit(call.exit);
}
console.log(JSON.stringify({ schema_version: 1, session_id: 'sess_fake', outcome: { status: 'completed' }, exit_code: 0, exit_classification: 'success', final_text: call.text ?? 'done', ...permissions }));
