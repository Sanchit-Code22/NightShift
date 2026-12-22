// Checks for values that come from the command line, and for paths built from them.
import { isAbsolute, relative, resolve } from 'node:path';

const CASE_ID = /^case-\d{3}$/;
const RUN_ID = /^case-\d{3}-\d{14}$/;
const SHIFT_ID = /^shift-\d{14}$/;
const SUPERVISOR_ID = /^supervisor-\d{14}$/;

export const isCaseId = (id) => typeof id === 'string' && CASE_ID.test(id);
export const isRunId = (id) => typeof id === 'string' && RUN_ID.test(id);
export const isShiftId = (id) => typeof id === 'string' && SHIFT_ID.test(id);
export const isSupervisorId = (id) => typeof id === 'string' && SUPERVISOR_ID.test(id);

// The log of a gate check that was made after the run had ended.
export const gateLogId = (runId) => `${assertRunId(runId)}-gate`;
export const isGateLogId = (id) => typeof id === 'string' && id.endsWith('-gate') && isRunId(id.slice(0, -'-gate'.length));

export function assertCaseId(id) {
  if (!isCaseId(id)) throw new Error(`invalid case id ${JSON.stringify(id)}: expected case-NNN (for example case-003)`);
  return id;
}

export function assertRunId(id) {
  if (!isRunId(id)) throw new Error(`invalid run id ${JSON.stringify(id)}: expected case-NNN-YYYYMMDDHHMMSS`);
  return id;
}

// True when target is base itself or somewhere below it (after resolving both).
export function isInsideDir(base, target) {
  const rel = relative(resolve(base), resolve(target));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

// Resolve target and return it, or throw when it is not below base.
export function insideOrThrow(base, target) {
  const full = resolve(base, target);
  if (full === resolve(base) || !isInsideDir(base, full)) throw new Error(`path ${JSON.stringify(String(target))} is outside ${base}`);
  return full;
}

// The workspace of a case: directly inside the workspace root.
export function workspacePath(workspaceRoot, caseId) {
  assertCaseId(caseId);
  const root = resolve(workspaceRoot);
  const ws = resolve(root, caseId);
  const rel = relative(root, ws);
  if (rel !== caseId || rel.startsWith('..') || isAbsolute(rel)) throw new Error(`workspace for ${caseId} is not directly inside ${root}`);
  return ws;
}
