// The crew: the one definition of its members, used by the server and every screen.
// kind: 'ai' is a model (Tirion), 'tool' is deterministic code, 'orchestrator' runs the shift.

const KIND_LABELS = { orchestrator: 'Omega orchestrator', tool: 'Tool agent', ai: 'AI agent · Tirion' };

const member = (id, name, kind, icon, role, real, description) => ({ id, name, kind, kindLabel: KIND_LABELS[kind], icon, role, real, description });

export const COORDINATOR = member(
  'coordinator', 'Coordinator', 'orchestrator', 'network',
  'Runs the shift, hands work between members, checkpoints',
  'Omega workflow runner (@future-agi/omega-core)',
  'Runs the members in order, saves a checkpoint after each step and resumes after a crash; it cannot write or judge code itself.',
);

// In the order the work is handed on. step is the workflow step (treat-2 is the step "treat").
export const WORKERS = [
  { step: 'intake', doing: 'is reading the case', ...member('intake', 'Intake', 'tool', 'inbox', 'Reads the case file, prepares the workspace', 'intake step', 'Reads the case file and checks that the workspace is ready; it cannot change source code and does not read the answers.') },
  { step: 'reproduce', doing: 'is running the repro test', ...member('reproducer', 'Reproducer', 'tool', 'flask', 'Writes and runs the failing repro test', 'reproduce step', 'Writes a repro test from the case and runs it; it cannot change the source code to make the test pass or fail.') },
  { step: 'bisect', doing: 'is searching for the first bad commit', ...member('time-of-death', 'Time-of-death', 'tool', 'commit-clock', 'Uses git bisect to find the first bad commit', 'bisect step', 'Tries older commits with git bisect to find where the bug began; it cannot rewrite history or edit the source.') },
  { step: 'treat', doing: 'is writing a fix', ...member('surgeon', 'Surgeon', 'ai', 'scalpel', 'Writes the fix', 'treat step, Tirion', 'Fixes source code in the case workspace. Cannot change tests, use the network, or write outside the workspace.') },
  { step: 'verify', doing: 'is checking', ...member('verifier', 'Verifier', 'tool', 'shield-check', 'Runs repro and existing tests, rejects test tampering', 'verify step', 'Runs the repro test and the existing tests on each fix; it cannot accept a fix that changes anything under test/.') },
  { step: 'second-opinion', doing: 'is trying to break the fix', ...member('second-opinion', 'Second opinion', 'ai', 'magnifier', 'Tries to break the fix, report-only', 'second-opinion step, Tirion', 'Tries to break the verified fix and reports what it finds; it cannot change the fix (any edits are thrown away) or use the network.') },
  { step: 'report', doing: 'is writing the report', ...member('reporter', 'Reporter', 'tool', 'file-text', 'Writes the report and confidence score', 'report step', 'Writes the report and scores confidence with a fixed formula; it cannot let a model choose the score.') },
];

export const CREW = [COORDINATOR, ...WORKERS];

export const memberById = (id) => CREW.find((m) => m.id === id) ?? COORDINATOR;

export function memberOfStep(name) {
  const step = String(name ?? '').replace(/-\d+$/, '');
  return WORKERS.find((m) => m.step === step) ?? COORDINATOR;
}

const memberOfRole = (role) => memberById(role === 'second-opinion' ? 'second-opinion' : 'surgeon');

const OWN_EVENTS = { 'bisect.result': 'time-of-death', 'verify.failed': 'verifier', 'report.written': 'reporter' };

// Who an event of the log belongs to. Runs, checkpoints and limits are the Coordinator's.
export function memberOfEvent({ event, data = {} }) {
  if (event.startsWith('step.')) return memberOfStep(data.step);
  if (event.startsWith('tirion.')) return memberOfRole(data.role);
  return memberById(OWN_EVENTS[event]);
}

// "Surgeon (Tirion)" for the AI agents.
export const signedName = (m) => (m.kind === 'ai' ? `${m.name} (Tirion)` : m.name);
