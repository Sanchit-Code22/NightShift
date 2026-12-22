// Small helpers for running other programs (git, npm, node).
import { spawnSync } from 'node:child_process';
import { absoluteCommand } from './exe.js';

// Logins for GitHub and SonarQube. Only the gate may use them, so no other program gets them:
// builds and tests run code that Tirion wrote.
const SECRET_NAME = /^(GH|GITHUB|SONAR)\w*TOKEN$/i;
export const isSecretName = (name) => SECRET_NAME.test(name);
export const secretEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([name]) => isSecretName(name)));
const publicEnv = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !isSecretName(name)));

// Run a program and return its result. It never throws, so callers can decide
// what a failure means (reject a commit, stop the whole run, ...).
export function run(cmd, args, { cwd, timeoutMs = 120_000, input, env = {} } = {}) {
  const [program, ...rest] = absoluteCommand(cmd, args);
  const r = spawnSync(program, rest, {
    cwd,
    env: { ...publicEnv(), ...env },
    windowsHide: true,
    input,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    code: r.status,
    timedOut: r.error?.code === 'ETIMEDOUT',
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    error: r.error,
  };
}

// Run git and return stdout. A failing git command throws.
export function git(cwd, args, opts) {
  const r = run('git', args, { cwd, ...opts });
  if (r.code !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim() || r.error}`);
  }
  return r.stdout;
}
