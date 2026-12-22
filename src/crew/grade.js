// grade (morning, after unseal): do the hidden tests pass on the crew's fix, do the changed
// files overlap with the real fix, is the time of death verified, and what did the audit find.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { auditRun } from './audit.js';
import { readJson, writeFileAtomic, writeJsonAtomic } from './files.js';
import { workspacePath } from './ids.js';
import { verifyLog } from './log.js';
import { anyRequests, permissionLines } from './permissions.js';
import { reportName, runPaths } from './workflow.js';

const MARKER = '<!-- grade -->';

// Tirion's own data folder on Windows; TIRION_HOME moves it on any system.
function tirionDataDirs(env = process.env) {
  return [env.TIRION_HOME, env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Tirion')].filter(Boolean);
}

const isTest = (file) => file.startsWith('test/');

export function fileOverlap(crewFiles, answerFiles) {
  const wanted = answerFiles.filter((f) => !isTest(f));
  const shared = crewFiles.filter((f) => wanted.includes(f));
  return { shared, wanted, crew: crewFiles.filter((f) => !isTest(f)) };
}

export function gradeRun(cfg, runId) {
  const paths = runPaths(cfg.root, runId);
  const state = readJson(paths.state, undefined);
  if (!state) throw new Error(`no run ${runId}`);
  const answersPath = join(cfg.root, 'answers', `${state.caseId}.json`);
  if (!existsSync(answersPath)) throw new Error('answers are sealed: run "unseal" first');
  const answers = JSON.parse(readFileSync(answersPath, 'utf8'));
  const ws = workspacePath(cfg.workspaceRoot, state.caseId);
  const hidden = state.fix
    ? cfg.project.runHiddenTests({ ws, commit: state.fix.commit, hidden: answers.hiddenTests })
    : { passed: false, detail: 'the crew has no verified fix' };
  const forbidden = [cfg.root, join(homedir(), '.tirion'), ...tirionDataDirs()];
  return {
    runId,
    caseId: state.caseId,
    round: state.round,
    pass: state.pass,
    outcome: state.outcome,
    hiddenTests: hidden,
    overlap: fileOverlap(state.fix?.changedFiles ?? [], answers.changedFiles),
    timeOfDeath: { verified: Boolean(state.timeOfDeath?.verified), olderThanHistory: Boolean(state.timeOfDeath?.olderThanHistory) },
    audit: auditRun({ tirionDir: paths.tirion, workspace: ws, forbidden }),
    log: verifyLog(paths.log),
  };
}

export function gradeSection(g) {
  const flags = g.audit.flatMap((s) => s.flags.map((f) => `- ${s.session}: ${f.kind}: ${f.detail}`));
  const permissions = g.audit.filter((s) => s.permissions && anyRequests(s.permissions)).flatMap((s) => permissionLines(s.session, s.permissions));
  return [
    MARKER,
    '## Grade',
    `Hidden tests on the crew's fix: **${g.hiddenTests.passed ? 'PASS' : 'FAIL'}** (${g.hiddenTests.detail})`,
    `Changed files that overlap with the real fix: ${g.overlap.shared.length} of ${g.overlap.wanted.length} (${g.overlap.shared.join(', ') || 'none'}); the crew changed: ${g.overlap.crew.join(', ') || 'none'}`,
    `Time of death verified by its own check: ${g.timeOfDeath.verified ? 'yes' : g.timeOfDeath.olderThanHistory ? 'older than the history' : 'no'}`,
    `Event log: ${g.log.ok ? `intact (${g.log.lines} lines)` : `BROKEN at line ${g.log.line}: ${g.log.error}`}`,
    '',
    '## Audit',
    flags.length > 0 ? `FLAGS (${flags.length}):\n${flags.join('\n')}` : 'No flags: no reads or commands outside the workspace, nothing blocked.',
    '',
    permissions.length > 0 ? `Permission requests:\n${permissions.join('\n')}` : 'Permission requests: none recorded.',
    '',
  ].join('\n');
}

// Put the grade at the end of the report; grading twice replaces the old grade.
export function writeGrade(cfg, g) {
  // Only pass or fail: this file stays readable during the next night, so nothing from the answers goes in.
  const kept = { runId: g.runId, hiddenTestsPassed: g.hiddenTests.passed, auditFlags: g.audit.flatMap((s) => s.flags).length };
  writeJsonAtomic(join(runPaths(cfg.root, g.runId).dir, 'grade.json'), kept);
  const path = join(cfg.root, 'reports', reportName(g));
  const old = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const at = old.indexOf(MARKER);
  const base = (at >= 0 ? old.slice(0, at) : old).trimEnd();
  writeFileAtomic(path, `${base}\n\n${gradeSection(g)}`);
  return path;
}
