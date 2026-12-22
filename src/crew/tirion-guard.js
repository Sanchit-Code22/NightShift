// Runs Tirion for the crew and makes sure it cannot outlive the crew.
// Usage: node tirion-guard.js <crew pid> <command> [args ...]
//
// Omega starts every subagent in a process group of its own, so a SIGKILL of the crew's
// group does not reach Tirion. An orphan would keep editing the workspace while the resumed
// run works in it. This guard is the leader of Tirion's group: when the crew is gone it
// kills that group, which holds only the guard, Tirion and Tirion's own children.
import { spawn } from 'node:child_process';

const CHECK_MS = 250;
const [crewPid, command, ...args] = process.argv.slice(2);

const child = spawn(command, args, { stdio: 'inherit' });

function killGroup() {
  child.kill('SIGKILL');
  try {
    process.kill(-process.pid, 'SIGKILL');
  } catch {
    // Not a group leader: killing the child was all there is to do.
  }
  process.exit(137);
}

const watch = setInterval(() => {
  if (process.ppid !== Number(crewPid)) killGroup();
}, CHECK_MS);

child.on('error', (error) => {
  console.error(error.message);
  process.exit(127);
});
child.on('exit', (code, signal) => {
  clearInterval(watch);
  process.exitCode = signal ? 1 : code;
});
