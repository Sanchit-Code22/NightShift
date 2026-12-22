// reports/<id>.md: evidence, time of death, cause, fix, second opinion and the confidence score.
import { git } from '../util.js';
import { confidence } from './confidence.js';
import { gateSection } from './gate-result.js';
import { anyRequests, permissionLines } from './permissions.js';

function timeOfDeathText(tod) {
  if (!tod) return 'Not looked for (the case ended before this step).';
  if (tod.olderThanHistory) return 'older than the history: the oldest commit still fails the repro test.';
  if (!tod.commit) return `Inconclusive: ${tod.inconclusive}.`;
  const check = tod.verified ? 'verified: the test fails here and passes at its parent' : 'NOT verified (the test did not fail here and pass at the parent)';
  return `Commit ${tod.commit} ("${tod.subject}"), ${check}.`;
}

export function fixDiff(ws, base, commit) {
  try {
    return git(ws, ['diff', base, commit, '--', '.', ':!.crew']).slice(0, 6000);
  } catch {
    return '(diff not available)';
  }
}

function fixText(state, ws) {
  if (!state.fix) return 'No verified fix.';
  const diff = state.fix.diff ?? fixDiff(ws, state.baseCommit, state.fix.commit);
  return [`Branch ${state.fix.branch}, commit ${state.fix.commit}.`, `Changed files: ${state.fix.changedFiles.join(', ') || 'none'}`, '```diff', diff, '```'].join('\n');
}

// Tirion's reply can hold the same section twice (an earlier message and the final one).
// Keep the first block of each: later blocks that start the same way are dropped.
export function dedupeBlocks(text) {
  const seen = new Set();
  return text
    .split(/\n\s*\n/)
    .filter((block) => {
      const key = block.trim().slice(0, 20);
      if (key.length < 20) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join('\n\n');
}

function secondOpinionText(second) {
  if (!second) return 'Not run.';
  const modified = second.modified ? '\n\nFLAG: the second opinion changed files; the changes were reverted.' : '';
  const plain =
    second.verdict === 'COULD_NOT_CHECK'
      ? 'The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.\n\n'
      : '';
  return `Verdict: ${second.verdict}\n\n${plain}${second.summary}${modified}`;
}

function permissionsText(list) {
  if (!list) return 'Not recorded.';
  const asked = list.filter(anyRequests);
  if (asked.length === 0) return 'Nothing needed approval.';
  return asked.flatMap((p) => permissionLines(`${p.role} (run ${p.run})`, p)).join('\n');
}

export function buildReport(state, ws) {
  const score = confidence(state);
  const gate = gateSection(state); // not in the score: it is a separate result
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
    state.fix ? dedupeBlocks(state.attempts.at(-1).summary) : 'Unknown.',
    '',
    '## Fix',
    fixText(state, ws),
    '',
    '## Second opinion',
    secondOpinionText(state.secondOpinion),
    '',
    ...(gate ? [gate, ''] : []),
    '## Tirion permissions',
    permissionsText(state.permissions),
    '',
    '## Limits',
    `Tirion runs: ${state.tirionRuns}. Active time: ${Math.round(state.carriedMs / 1000)} s.`,
    '',
  ];
  return lines.join('\n');
}
