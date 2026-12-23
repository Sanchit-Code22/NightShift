// The result of the SonarQube gate as data and as words. It never talks to GitHub or SonarQube.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gateLogId } from './ids.js';

const WORDS = {
  PASSED: 'Ready for a person to merge.',
  FAILED: 'Not ready to merge: the quality gate failed.',
  NOT_CHECKED: 'Not ready to merge: there is no SonarQube result for this commit.',
};

const FIX_WORDS = {
  APPLIED: 'Tirion changed the fix and it passed the repro test and all existing tests again.',
  BROKE_TESTS: "Tirion's change failed the tests, so the earlier, tested fix was kept.",
  HID_FINDING: "Tirion's change told SonarQube to skip a line, so the earlier fix was kept.",
  NO_CHANGE: 'Tirion was asked to improve the fix and changed nothing.',
  NOT_DONE: 'Tirion could not work on the findings.',
};

const HEADING = '## SonarQube gate';

// Text from SonarQube is data: one line, no backticks, limited length.
export const plainText = (value, max = 300) => String(value ?? '').replaceAll('`', "'").replaceAll(/\s+/g, ' ').trim().slice(0, max);

const issueLine = (i) => `${i.file ?? 'unknown file'}${i.line ? `:${i.line}` : ''} ${i.severity ?? ''} ${i.rule ?? ''}: ${i.message}`.replaceAll(/ {2,}/g, ' ');
const conditionLine = (c) => `condition ${c.metric}: ${c.actual ?? 'no value'}, the limit is ${c.limit ?? 'not known'}`;

// What the gate did not like, one line each.
export const findingLines = (gate) => [...(gate?.issues ?? []).map(issueLine), ...(gate?.conditions ?? []).map(conditionLine)];

// The last gate.result in a list of log events, as { status, sha, prUrl, ..., checkedAt }.
export function lastResult(events) {
  const found = events.findLast((e) => e?.event === 'gate.result');
  return found && { ...found.data, checkedAt: found.ts };
}

// "crew gate <run-id>" writes to its own log, because the log of a finished run never changes.
function laterResult(root, runId) {
  const path = join(root, 'runs', `${gateLogId(runId)}.jsonl`);
  if (!existsSync(path)) return undefined;
  return lastResult(readFileSync(path, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return []; // verifyLog is what reports a damaged line
    }
  }));
}

// The newest gate result of a run, or undefined when the gate was off.
export const gateOf = (root, state) => laterResult(root, state.runId) ?? state.gate;

// Did Tirion fix what the first check found?
function fixText(state) {
  if (!state.gateFix) return undefined;
  const { result, reason } = state.gateFix;
  return [FIX_WORDS[result] ?? result, reason && `(${plainText(reason)})`].filter(Boolean).join(' ');
}

export function gateSection(state, gate = state.gate) {
  if (!gate) return undefined;
  const first = state.gateChecks?.[0];
  const recheck = first && first.sha !== gate.sha;
  const findings = findingLines(gate);
  return [
    HEADING,
    `Result: **${gate.status}**. ${WORDS[gate.status] ?? ''}${gate.reason ? ` Reason: ${plainText(gate.reason)}.` : ''}`,
    `Pull request: ${gate.prUrl ?? 'none'}`,
    `Checked commit: ${gate.sha ?? 'none'}${gate.checkedAt ? ` (${gate.checkedAt})` : ''}`,
    ...(recheck ? ['', `First check: ${first.status}.`, ...findingLines(first).map((l) => `- \`${plainText(l)}\``)] : []),
    ...(fixText(state) ? ['', fixText(state)] : []),
    ...(findings.length > 0 ? ['', 'Findings:', ...findings.map((l) => `- \`${plainText(l)}\``)] : []),
  ].join('\n');
}

// Put the section into a report that exists already, or replace the one it has.
export function withGateSection(report, section) {
  const text = report.replaceAll('\r\n', '\n');
  const at = text.indexOf(`\n${HEADING}\n`);
  const next = text.indexOf('\n## ', at + 1);
  if (at >= 0) return `${text.slice(0, at)}\n${section}\n${next >= 0 ? text.slice(next) : ''}`;
  const before = text.indexOf('\n## Tirion permissions\n');
  if (before < 0) return `${text.trimEnd()}\n\n${section}\n`;
  return `${text.slice(0, before)}\n${section}\n${text.slice(before)}`;
}

// The line for "needs you" in the morning. Only PASSED is ready for a person to merge.
export function gateNeedsYou(gate) {
  if (!gate) return '';
  const where = gate.prUrl ? ` ${gate.prUrl}` : '';
  if (gate.status === 'PASSED') return ` SonarQube passed: ready for a person to merge.${where}`;
  if (gate.status === 'FAILED') return ` SonarQube failed with ${(gate.findings ?? findingLines(gate)).length} finding(s): do not merge it yet.${where}`;
  return ` SonarQube did not check it (${plainText(gate.reason) || 'no reason given'}): run "npm run crew -- gate <run-id>".${where}`;
}
