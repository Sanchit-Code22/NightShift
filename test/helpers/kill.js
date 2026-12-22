// Kill a crew run at once, like pulling the plug: the crew (a process group leader) and its fake Tirion.
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

function killOne(pid) {
  try {
    process.kill(pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error; // already gone
  }
}

export function killAll(crewPid, tirionPid) {
  if (process.platform === 'win32') {
    // Windows has no process groups: /T kills the whole tree.
    spawnSync(join(process.env.SystemRoot, 'System32', 'taskkill.exe'), ['/PID', String(crewPid), '/T', '/F'], { windowsHide: true });
  } else {
    killOne(-crewPid);
  }
  killOne(tirionPid); // the fake Tirion may have left the group
}
