// The prompts the crew sends to Tirion. They hold the symptom only, never the answers.

const fence = (text) => '```\n' + text + '\n```';

function symptom(c) {
  return [
    `Symptom: ${c.summary}`,
    `Call: ${c.call} with options ${JSON.stringify(c.options)}`,
    `Input:\n${fence(c.input)}`,
    `Expected output:\n${fence(c.expectedOutput)}`,
    `Actual output:\n${fence(c.actualOutput)}`,
    `Comparison rule: ${c.comparisonNote}`,
  ].join('\n\n');
}

const RULES = [
  'Rules:',
  '- Work only inside the current folder. Do not read or write anywhere else.',
  '- Use only relative paths inside the current folder; any command that touches a path outside it will be refused and ends your session.',
  '- Do not run npm install, npm view, npm pack, curl, wget or git fetch. Do not use the network.',
  '- Do not change test files.',
].join('\n');

export function treatPrompt({ spec, project, timeOfDeath, feedback, notes }) {
  const parts = [
    'ROLE: treat',
    'There is a bug in the project in the current folder (a git checkout). Fix it in the source code.',
    symptom(spec),
    `A repro test is in .crew/repro.mjs. Build with "${project.build.join(' ')}", then run "node .crew/repro.mjs". It must exit 0 when the bug is fixed. All existing tests must keep passing.`,
  ];
  if (timeOfDeath?.commit) parts.push(`The bug first appeared in commit ${timeOfDeath.commit} ("${timeOfDeath.subject}").`);
  if (notes) parts.push(`Notes from the previous attempt (an earlier run that did not solve this; its changes are not in this folder):\n${fence(notes)}`);
  if (feedback) parts.push(`Your previous fix was checked and failed:\n${fence(feedback)}\nImprove it.`);
  parts.push(RULES, 'When done, reply with a short description of the cause and your fix.');
  return parts.join('\n\n');
}

export function secondOpinionPrompt({ spec, project }) {
  return [
    'ROLE: second-opinion',
    'The project in the current folder has just been fixed for the bug below. Try to break the fix with NEW inputs (edge cases, similar inputs, inputs that used to work).',
    symptom(spec),
    `Build with "${project.build.join(' ')}" and try inputs with small scripts.`,
    'Write each test script as a file under .crew/probe/ and run it with "node .crew/probe/<name>.mjs". Do not use "node -e".',
    'Report only. Apart from your scripts under .crew/probe/, do NOT change any file in this folder.',
    RULES,
    'End your reply with one line: "VERDICT: HOLDS" if you could not break the fix, or "VERDICT: BROKEN" followed by the inputs that give a wrong output.',
  ].join('\n\n');
}
