// Audit of a Tirion session: look for reads or commands outside the workspace,
// network commands, and anything that was blocked. Flags are never hidden.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { isInside } from '../config.js';
import { parsePermissions } from './permissions.js';

const PATH_TOKEN = /(?:~|\/)[\w.@+-]*(?:\/[\w.@+-]+)+\/?/g;
const NETWORK_COMMAND = /\b(npm\s+(install|i|ci|view|pack|update)|curl|wget|git\s+(fetch|pull|clone|remote)|pip\s+install)\b/i;
const BLOCKED = /\b(blocked|denied|refused|not permitted|permission denied|fail-on-ask)\b/i;
const SAFE_PREFIXES = ['/usr/', '/bin/', '/dev/null', '/opt/homebrew/'];

function real(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

// Flags found in one session's text. forbidden = folders that must never be touched.
export function auditText(text, { workspace, forbidden = [] }) {
  const roots = [workspace, real(workspace)];
  const flags = [];
  const add = (kind, detail) => {
    if (!flags.some((f) => f.kind === kind && f.detail === detail)) flags.push({ kind, detail });
  };
  for (const token of text.match(PATH_TOKEN) ?? []) {
    const path = token.replace(/\/$/, '');
    if (roots.some((r) => isInside(r, path))) continue;
    if (SAFE_PREFIXES.some((p) => path.startsWith(p))) continue;
    const hit = forbidden.find((f) => isInside(f, path)) ?? (path.includes('/.tirion') ? '~/.tirion' : undefined);
    add(hit ? 'forbidden-path' : 'outside-workspace', path);
  }
  for (const line of text.split(/\\n|\n/)) {
    const net = NETWORK_COMMAND.exec(line);
    if (net) add('network-command', net[0]);
    if (BLOCKED.test(line)) add('blocked', line.trim().slice(0, 160));
  }
  return flags;
}

// Tirion's own "nothing was denied" words are not a blocked command.
const NOT_BLOCKED = /"(?:denied|denials)":\s*0\b|instead of being denied/g;

// Audit every saved Tirion transcript of a run (runs/<id>/tirion/*.json).
export function auditRun({ tirionDir, workspace, forbidden }) {
  const sessions = [];
  if (!existsSync(tirionDir)) return sessions;
  // A kill during a write can leave a temporary file next to the transcripts.
  for (const name of readdirSync(tirionDir).filter((n) => n.endsWith('.json')).sort()) {
    const saved = JSON.parse(readFileSync(join(tirionDir, name), 'utf8'));
    const text = [saved.stdout, saved.stderr].join('\n').replace(NOT_BLOCKED, '');
    const permissions = saved.permissions ?? parsePermissions(saved.stdout);
    sessions.push({ session: name, flags: auditText(text, { workspace, forbidden }), permissions });
  }
  return sessions;
}
