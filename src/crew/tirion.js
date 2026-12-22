// One Tirion call, run as a supervised Omega subagent (recipe 52). Never --allow-network.
import { fileURLToPath } from 'node:url';
import { CommandSubagentRunner, InMemoryTraceSink, LocalSandbox, createShellSubagentProfile } from '@future-agi/omega-core';
import { isSecretName } from '../util.js';

const GUARD = fileURLToPath(new URL('tirion-guard.js', import.meta.url));

// Only these settings from the crew's own environment reach Tirion. USER and LOGNAME are
// not secrets; Tirion's Claude plan sign-in needs them.
// On Windows the profile folders do the same job, and programs need the system ones to start.
export const IDENTITY_ENV = [
  'USER', 'LOGNAME', 'USERNAME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'HOMEDRIVE', 'HOMEPATH',
  'SystemDrive', 'SystemRoot', 'ComSpec', 'PATHEXT', 'ProgramFiles', 'ProgramData',
];
const IDENTITY = new Set(IDENTITY_ENV.map((n) => n.toUpperCase())); // names ignore case on Windows
// A GitHub or SonarQube login never gets through, not even when it is asked for by name.
export function passedEnv(extraNames = []) {
  const names = Object.keys(process.env).filter((n) => !isSecretName(n)).filter((n) => n.startsWith('TIRION_') || IDENTITY.has(n.toUpperCase()) || extraNames.includes(n));
  return Object.fromEntries(names.map((n) => [n, process.env[n]]));
}

// cfg.tirion = { command, args?, env?, passEnv? }. Returns { status, exitCode, timedOut, stdout, stderr, durationMs }.
// Permission mode is fail-on-ask on purpose: in a real test, allow-and-record approved and ran a
// shell write to a file outside the workspace, which is not safe for an unattended run. With
// fail-on-ask anything that needs approval is denied and that Tirion call ends.
export async function callTirion(cfg, { prompt, workspace, timeoutSecs }) {
  const { command, args = [], env = {}, passEnv = [] } = cfg.tirion;
  const profile = createShellSubagentProfile({
    id: 'tirion',
    name: 'Tirion',
    // The guard kills Tirion when the crew process dies (see tirion-guard.js).
    command: process.execPath,
    args: [GUARD, String(process.pid), command, ...args, '--prompt', prompt, '--cd', workspace, '--format', 'result-json', '--timeout', String(timeoutSecs), '--prompt-permission-mode', 'fail-on-ask', '--access', 'workspace'],
    cwd: workspace,
    env: { ...passedEnv(passEnv), ...env },
    timeoutMs: (timeoutSecs + 30) * 1000,
  });
  const sandbox = new LocalSandbox({ mode: 'local', root: workspace, inheritEnv: false });
  const result = await new CommandSubagentRunner({ previewChars: 200_000 }).run({
    task: 'crew task: see --prompt',
    profile,
    sandbox,
    trace: new InMemoryTraceSink(),
    parent: { agentId: 'crew' },
  });
  const { status, exitCode, timedOut, stdout, stderr, durationMs } = result;
  return { status, exitCode, timedOut, stdout, stderr, durationMs };
}
