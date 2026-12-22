#!/usr/bin/env node
// Bug Autopsy Crew command line.
//
//   node src/crew.js prepare [case-id ...]      install dependencies once (npm ci --ignore-scripts)
//   node src/crew.js run <case-id>              run one case
//   node src/crew.js run --resume <run-id>      continue a killed run from its last checkpoint
//   node src/crew.js nightly                    run every case that is not finished
//   node src/crew.js nightly --until=HH:MM      night shift: the same, then a second try for unsolved
//                                               cases, until the next HH:MM (local time)
//   node src/crew.js nightly --until=HH:MM --recheck
//                                               one more run of every solved case (consistency)
//   node src/crew.js shift --until=HH:MM --kills=N [--seed=S]
//                                               supervised night shift that kills its own crew N times
//   node src/crew.js gate <run-id>             SonarQube gate for a solved run that has no result yet
//   node src/crew.js gate restore              put the fork's main branch back to the newest base commit
//   node src/crew.js nights                     rebuild docs/data/nights from runs/
//   node src/crew.js verify-log <run-id>        check the hash chain of runs/<run-id>.jsonl
//   node src/crew.js seal | unseal              lock / unlock answers/ (passphrase typed with no echo)
//   node src/crew.js grade <run-id>             morning grade and audit (after unseal)
//
// Options: --root=DIR --workspaces=DIR --tirion=PATH --tirion-arg=ARG --project=FILE
//          --gate-fork=OWNER/REPO --gate-project=KEY   (the SonarQube gate; off without them)
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './util.js';
import { assertCaseId, assertRunId, isCaseId, isGateLogId, isShiftId, isSupervisorId, workspacePath } from './crew/ids.js';
import { loadConfig } from './crew/config.js';
import { gateRun, restoreMain } from './crew/gate-command.js';
import { gradeRun, writeGrade } from './crew/grade.js';
import { verifyLog } from './crew/log.js';
import { saveNights, trySaveNights } from './crew/nights.js';
import { readPassphrase, sealProject, unsealProject } from './crew/seal.js';
import { shift, summaryOf } from './crew/shift.js';
import { supervise } from './crew/supervisor.js';
import { nightly, runCase, runPaths } from './crew/workflow.js';

// "--resume ID" is the same as "--resume=ID", and "--until HH:MM" as "--until=HH:MM".
export function normalizeArgs(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (['--resume', '--until', '--kills', '--seed'].includes(argv[i]) && argv[i + 1] && !argv[i + 1].startsWith('--')) out.push(`${argv[i]}=${argv[++i]}`);
    else out.push(argv[i]);
  }
  return out;
}

function prepare(cfg, ids) {
  const wanted = ids.length > 0 ? ids : readdirSync(join(cfg.root, 'cases')).filter(isCaseId);
  for (const id of wanted) {
    const ws = workspacePath(cfg.workspaceRoot, assertCaseId(id));
    if (!existsSync(ws)) throw new Error(`no workspace for ${id} in ${cfg.workspaceRoot}`);
    const [cmd, ...args] = cfg.project.install;
    const r = run(cmd, args, { cwd: ws, timeoutMs: 600_000 });
    console.log(`${id}: ${r.code === 0 ? 'dependencies installed' : `FAILED: ${r.stderr.trim().slice(-300)}`}`);
    if (r.code !== 0) process.exitCode = 1;
  }
}

async function newPassphrase() {
  const first = await readPassphrase('Passphrase: ');
  if (first !== (await readPassphrase('Again: '))) throw new Error('the two passphrases differ');
  return first;
}

const flagValue = (flags, name) => flags.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

// The supervised shift. Every other flag (--root, --tirion ...) is handed on to its children.
async function runSupervised(cfg, flags) {
  const until = flagValue(flags, 'until');
  const kills = flagValue(flags, 'kills') ?? '';
  if (until === undefined || !/^\d{1,2}$/.test(kills)) throw new Error('usage: shift --until=HH:MM --kills=N [--seed=S]');
  const passFlags = flags.filter((a) => !/^--(until|kills|seed|recheck)(=|$)/.test(a));
  const done = await supervise(cfg, { until, kills: Number(kills), seed: flagValue(flags, 'seed'), passFlags });
  console.log(`${done.supervisorId}: ${done.stopped ? 'stopped' : 'finished'} after ${done.hours} h, ${done.kills} kills, ${done.resumes} resumes`);
  if (done.stopped) process.exitCode = 1;
}

async function runShift(cfg, until, recheck) {
  try {
    const done = await shift(cfg, { until, recheck });
    console.log(summaryOf(done));
    // 2, not 1: the shift did its work, but some cases ended with an error.
    if (done.totals.failed > 0) process.exitCode = 2;
  } catch (error) {
    if (error.shift) console.log(summaryOf(error.shift));
    throw error;
  }
}

async function runGate(cfg, target) {
  if (target === 'restore') return console.log(JSON.stringify(await restoreMain(cfg)));
  const gate = await gateRun(cfg, assertRunId(target));
  trySaveNights(cfg);
  console.log(JSON.stringify(gate, null, 2));
  if (gate.status !== 'PASSED') process.exitCode = 1;
  return undefined;
}

async function main(rawArgs) {
  const argv = normalizeArgs(rawArgs);
  const [command, ...rest] = argv.filter((a) => !a.startsWith('--') || a === '--resume');
  const flags = argv.filter((a) => a.startsWith('--'));
  const cfg = await loadConfig(flags);
  const resume = flags.find((a) => a.startsWith('--resume='))?.slice('--resume='.length);
  switch (command) {
    case 'prepare':
      return prepare(cfg, rest);
    case 'run': {
      const caseId = rest[0] ?? (resume ? undefined : null);
      if (caseId === null) throw new Error('usage: run <case-id>  or  run --resume <run-id>');
      if (caseId !== null && caseId !== undefined) assertCaseId(caseId);
      if (resume !== undefined) assertRunId(resume);
      const state = await runCase(cfg, { caseId: caseId ?? resume.replace(/-\d{14}$/, ''), resume });
      trySaveNights(cfg);
      console.log(JSON.stringify({ runId: state.runId, outcome: state.outcome, reason: state.reason, error: state.error }));
      process.exitCode = state.error ? 1 : 0;
      return undefined;
    }
    case 'nightly': {
      const until = flags.find((a) => a === '--until' || a.startsWith('--until='));
      const recheck = flags.includes('--recheck');
      if (until !== undefined) return runShift(cfg, until.slice('--until='.length), recheck);
      if (recheck) throw new Error('--recheck needs --until=HH:MM');
      console.log(JSON.stringify(await nightly(cfg), null, 2));
      return undefined;
    }
    case 'shift':
      return runSupervised(cfg, flags);
    case 'gate':
      return runGate(cfg, rest[0]);
    case 'nights':
      return console.log(JSON.stringify(saveNights(cfg), null, 2));
    case 'verify-log': {
      const isNightLog = isShiftId(rest[0]) || isSupervisorId(rest[0]) || isGateLogId(rest[0]);
      const result = verifyLog(runPaths(cfg.root, isNightLog ? rest[0] : assertRunId(rest[0])).log);
      console.log(JSON.stringify(result));
      process.exitCode = result.ok ? 0 : 1;
      return undefined;
    }
    case 'seal':
      return console.log(`answers/ sealed into ${sealProject(cfg.root, await newPassphrase())}; answers/ and work/marked removed`);
    case 'unseal': {
      const ask = (name) => readPassphrase(`Passphrase for ${name}: `);
      return console.log(`unsealed: ${(await unsealProject(cfg.root, await readPassphrase('Passphrase: '), { ask })).join(', ')}`);
    }
    case 'grade': {
      const grade = gradeRun(cfg, assertRunId(rest[0]));
      console.log(JSON.stringify(grade, null, 2));
      const path = writeGrade(cfg, grade);
      trySaveNights(cfg);
      return console.log(`report updated: ${path}`);
    }
    default:
      throw new Error('commands: prepare, run, nightly, gate, nights, shift, verify-log, seal, unseal, grade (see the top of src/crew.js)');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
  });
}
