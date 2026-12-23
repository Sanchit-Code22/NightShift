// Settings of one crew run, built from the command line and the environment.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJECT_ROOT, workspaceRoot } from '../config.js';
import { IS_WINDOWS, resolveExe } from '../exe.js';
import markedProject from './marked-project.js';
import { gateSettings } from './sonar-gate.js';

export const DEFAULT_LIMITS = {
  wallMs: 30 * 60 * 1000, // per case
  tirionRuns: 4, // per case; one more when the SonarQube gate is on
  bisectMs: 10 * 60 * 1000,
  tirionTimeoutSecs: 600, // for one Tirion call
  retryWaitsMs: [30_000, 60_000, 120_000], // waits before each retry after a lost model connection
};

const valueOf = (argv, name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

// A Windows terminal opened before the install has no tirion on PATH: use the installer's folder.
function defaultTirion() {
  if (!IS_WINDOWS) return 'tirion';
  try {
    return resolveExe('tirion');
  } catch {
    return 'tirion';
  }
}

export async function loadConfig(argv = [], env = process.env) {
  const projectPath = valueOf(argv, 'project');
  const project = projectPath ? (await import(pathToFileURL(resolve(projectPath)).href)).default : markedProject;
  const root = resolve(valueOf(argv, 'root') ?? PROJECT_ROOT);
  return {
    root,
    workspaceRoot: workspaceRoot(argv, env),
    project,
    baseBranch: 'main',
    limits: { ...DEFAULT_LIMITS },
    tirion: { command: valueOf(argv, 'tirion') ?? env.TIRION_BIN ?? defaultTirion(), args: argv.filter((a) => a.startsWith('--tirion-arg=')).map((a) => a.slice('--tirion-arg='.length)) },
    gate: gateSettings(argv, env), // undefined: the gate is off
    now: Date.now,
    timeZone: env.NIGHT_TZ || new Intl.DateTimeFormat().resolvedOptions().timeZone, // decides which night a run belongs to
    allowReadable: false,
  };
}
