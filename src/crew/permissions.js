// The permission requests Tirion reports in its result-json: what it allowed or denied.

const MAX_REQUESTS = 50;

const oneLine = (value) => (typeof value === 'string' ? value : JSON.stringify(value)).replace(/\s+/g, ' ').slice(0, 200);

function resultPermissions(stdout) {
  try {
    return JSON.parse(String(stdout).trim()).permissions;
  } catch {
    return undefined;
  }
}

// { mode, auto_approved, denied, requests } or undefined when the output holds no permissions.
// Any list inside "permissions" counts as recorded requests.
export function parsePermissions(stdout) {
  const found = resultPermissions(stdout);
  if (!found || typeof found !== 'object') return undefined;
  const requests = Object.values(found).filter(Array.isArray).flat().slice(0, MAX_REQUESTS).map(oneLine);
  return { mode: String(found.mode ?? 'unknown'), auto_approved: Number(found.auto_approved) || 0, denied: Number(found.denied) || 0, requests };
}

export const anyRequests = (p) => p.auto_approved > 0 || p.denied > 0 || p.requests.length > 0;

// One summary for several calls of the same session (the first call and its retries).
export function mergePermissions(list) {
  if (list.length === 0) return undefined;
  return {
    mode: list.at(-1).mode,
    auto_approved: list.reduce((n, p) => n + p.auto_approved, 0),
    denied: list.reduce((n, p) => n + p.denied, 0),
    requests: list.flatMap((p) => p.requests).slice(0, MAX_REQUESTS),
  };
}

// Markdown list lines: the counts of one session, then each recorded request.
export function permissionLines(label, p) {
  const head = `- ${label}: mode ${p.mode}, ${p.auto_approved} approved automatically, ${p.denied} denied`;
  return [head, ...p.requests.map((r) => `- ${label} request: ${r.replaceAll('`', "'")}`)];
}
