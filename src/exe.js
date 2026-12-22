// Absolute paths of programs, so a run never depends on the order of the PATH variable.
import { existsSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';

export const IS_WINDOWS = process.platform === 'win32';
const UNIX_DIRS = ['/usr/bin', '/opt/homebrew/bin', '/usr/local/bin'];
const found = new Map();

// Where a program can be: fixed directories first. Only Windows also looks in the absolute
// PATH entries, because Git may be installed on any drive there.
export function searchDirs(name, { windows = IS_WINDOWS, env = process.env } = {}) {
  if (!windows) return UNIX_DIRS;
  const under = (base, ...parts) => (base ? [join(base, ...parts)] : []);
  const fixed = {
    git: [...under(env.ProgramFiles, 'Git', 'cmd'), ...under(env.LOCALAPPDATA, 'Programs', 'Git', 'cmd')],
    gh: under(env.ProgramFiles, 'GitHub CLI'),
    tirion: under(env.LOCALAPPDATA, 'Programs', 'tirion'),
  };
  const onPath = (env.PATH ?? '').split(delimiter).filter((d) => isAbsolute(d));
  return [...(fixed[name] ?? []), ...onPath];
}

// Find a program once. Throws when it is missing.
export function resolveExe(name) {
  if (name === 'node') return process.execPath;
  if (!found.has(name)) {
    const file = IS_WINDOWS ? `${name}.exe` : name;
    const dirs = searchDirs(name);
    const dir = dirs.find((d) => existsSync(join(d, file)));
    if (!dir) throw new Error(`cannot find ${file} in ${dirs.join(', ')}`);
    found.set(name, join(dir, file));
  }
  return found.get(name);
}

// npm is a .cmd file on Windows, which cannot be started without a shell. Run its script with node instead.
function windowsNpm() {
  const script = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (!existsSync(script)) throw new Error(`cannot find npm: ${script} does not exist`);
  return [process.execPath, script];
}

// The same files on every system: no CRLF conversion, and no 260-character path limit on Windows.
const GIT_OPTIONS = ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', '-c', 'core.longpaths=true'];

// Turn a command into [absolute program, ...arguments]. Programs other than git, npm and node are left as given.
export function absoluteCommand(cmd, args = []) {
  if (cmd === 'npm' && IS_WINDOWS) return [...windowsNpm(), ...args];
  if (cmd === 'git') return [resolveExe('git'), ...GIT_OPTIONS, ...args];
  if (cmd === 'npm' || cmd === 'node') return [resolveExe(cmd), ...args];
  return [cmd, ...args];
}
