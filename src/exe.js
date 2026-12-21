// Absolute paths of programs, so a run never depends on the PATH variable.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const FIXED_DIRS = ['/usr/bin', '/opt/homebrew/bin', '/usr/local/bin'];
const found = new Map();

// Find a program in fixed system directories once. Throws when it is missing.
export function resolveExe(name) {
  if (name === 'node') return process.execPath;
  if (!found.has(name)) {
    const dir = FIXED_DIRS.find((d) => existsSync(join(d, name)));
    if (!dir) throw new Error(`cannot find ${name} in ${FIXED_DIRS.join(', ')}`);
    found.set(name, join(dir, name));
  }
  return found.get(name);
}

// Swap git, npm and node for their absolute paths; any other command is left as given.
export const absoluteCommand = (cmd) => (cmd === 'git' || cmd === 'npm' || cmd === 'node' ? resolveExe(cmd) : cmd);
