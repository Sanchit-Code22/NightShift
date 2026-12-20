// Where things live. The workspace folder is configurable and must be OUTSIDE
// this repository, so an agent in a workspace cannot reach answers/ or work/.
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

// The marked commit we search from (the newest commit when the cases were built).
// Pinned so everyone who runs the builder gets the same cases, even after marked
// gets new commits. Change it on purpose to get a different set.
export const MARKED_PINNED_COMMIT = '2b6b2f7ff9939394ec797957dce906bc580f54ce';

export const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Priority: --workspaces=PATH, then NIGHT_SHIFT_WORKSPACES, then the default.
export function workspaceRoot(argv = [], env = {}, home = homedir()) {
  const flag = argv.find((a) => a.startsWith('--workspaces='));
  const chosen = flag?.slice('--workspaces='.length) || env.NIGHT_SHIFT_WORKSPACES;
  return resolve(chosen || join(home, 'night-shift-workspaces'));
}

export function isInside(parent, child) {
  const rel = relative(resolve(parent), resolve(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

// Refuse a workspace folder that is inside the project folder.
export function assertOutsideProject(root, projectRoot = PROJECT_ROOT) {
  if (isInside(projectRoot, root)) {
    throw new Error(
      `Workspace folder ${root} is inside the project (${projectRoot}). ` +
        'Agents could reach answers/ and work/ from there. Choose a folder outside it.',
    );
  }
}
