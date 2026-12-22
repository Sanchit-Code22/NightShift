// A crew with the fake gate that is killed at one point of the gate, like pulling the plug.
//   node gate-child.js <json: { cfg, projectUrl, fork, crashAt }>
import { runCase } from '../../src/crew/workflow.js';
import { fakeGate } from './fake-gate.js';

const { cfg, projectUrl, fork, crashAt } = JSON.parse(process.argv[2]);
const die = () => {
  process.kill(process.pid, 'SIGKILL');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10_000); // nothing after this may run
};
const { gate } = fakeGate(fork, {
  onCall: (name) => name === crashAt && die(), // "pulls" is the first question after the push
  afterOpen: () => crashAt === 'opened' && die(),
});
await runCase({ ...cfg, project: (await import(projectUrl)).default, gate, now: Date.now }, { caseId: 'case-001' });
console.log('the crew was not killed');
