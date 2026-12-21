// reports/<id>.md: evidence, time of death, cause, fix, second opinion and the confidence score.
import { git } from '../util.js';
import { confidence } from './confidence.js';

function timeOfDeathText(tod) {
  if (!tod) return 'Not looked for (the case ended before this step).';
  if (tod.olderThanHistory) return 'older than the history: the oldest commit still fails the repro test.';
  if (!tod.commit) return `Inconclusive: ${tod.inconclusive}.`;
  const check = tod.verified ? 'verified: the test fails here and passes at its parent' : 'NOT verified (the test did not fail here and pass at the parent)';
  return `Commit ${tod.commit} ("${tod.subject}"), ${check}.`;
}

function fixText(state, ws) {
  if (!state.fix) return 'No verified fix.';
  let diff = '';
  try {
    diff = git(ws, ['diff', state.baseCommit, state.fix.commit, '--', '.', ':!.crew']).slice(0, 6000);
  } catch {
    diff = '(diff not available)';
  }
  return [`Branch ${state.fix.branch}, commit ${state.fix.commit}.`, `Changed files: ${state.fix.changedFiles.join(', ') || 'none'}`, '```diff', diff, '```'].join('\n');
}

function secondOpinionText(second) {
  if (!second) return 'Not run.';
  const modified = second.modified ? '\n\nFLAG: the second opinion changed files; the changes were reverted.' : '';
  return `Verdict: ${second.verdict}\n\n${second.summary}${modified}`;
}

export function buildReport(state, ws) {
  const score = confidence(state);
  const lines = [
    `# Report: ${state.caseId}`,
    '',
    `Run: ${state.runId}`,
    `Outcome: **${state.outcome}**${state.reason ? ` (${state.reason})` : ''}`,
    `Confidence: **${score.score} / 100**`,
    '',
    '| Part | Points | Max |',
    '|---|---|---|',
    ...score.parts.map((p) => `| ${p.name} | ${p.points} | ${p.max} |`),
    '',
    '## Evidence',
    state.reproOutput ? `Repro test before the fix:\n\n\`\`\`\n${state.reproOutput}\n\`\`\`` : 'The repro test did not run.',
    '',
    '## Time of death',
    timeOfDeathText(state.timeOfDeath),
    '',
    '## Cause',
    state.fix ? state.attempts.at(-1).summary : 'Unknown.',
    '',
    '## Fix',
    fixText(state, ws),
    '',
    '## Second opinion',
    secondOpinionText(state.secondOpinion),
    '',
    '## Limits',
    `Tirion runs: ${state.tirionRuns}. Active time: ${Math.round(state.carriedMs / 1000)} s.`,
    '',
  ];
  return lines.join('\n');
}
