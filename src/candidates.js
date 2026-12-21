// Step 2: find commits that look like bug fixes touching both src/ and test/.
import { git } from './util.js';

// Conventional Commit "fix" subjects: fix: ..., fix(scope): ..., fix!: ...
const FIX_SUBJECT = /^fix(\([^)]*\))?!?:/;

export function isFixSubject(subject) {
  return FIX_SUBJECT.test(subject);
}

// Spec tests are pairs test/specs/new/<name>.md + <name>.html (markdown in,
// HTML out). Return the names of pairs that this commit added or changed.
export function changedSpecNames(files) {
  const names = new Set();
  for (const f of files) {
    if (f.status === 'D') continue;
    const m = /^test\/specs\/new\/([^/]+)\.(md|html)$/.exec(f.path);
    if (m) names.add(m[1]);
  }
  return [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// Decide from commit facts alone (no building yet). Returns {ok} or
// {ok:false, reason}.
export function classifyCommit({ subject, parents, files, duplicateSubject = false }) {
  if (parents.length > 1) return { ok: false, reason: 'merge commit (skipped)' };
  if (parents.length === 0) return { ok: false, reason: 'root commit has no parent' };
  if (!isFixSubject(subject)) return { ok: false, reason: 'not a bug fix (subject does not start with fix:)' };
  if (duplicateSubject) {
    return { ok: false, reason: 'another commit has the same subject (possible re-land, fix could already be in history)' };
  }
  if (!files.some((f) => f.path.startsWith('src/'))) return { ok: false, reason: 'does not change src/' };
  if (!files.some((f) => f.path.startsWith('test/'))) return { ok: false, reason: 'does not change test/' };
  if (changedSpecNames(files).length === 0) {
    return { ok: false, reason: 'no spec test (markdown/html pair in test/specs/new/) added or changed' };
  }
  return { ok: true };
}

// Read the commit list for a date range, newest first.
// `from` is the commit to search backwards from (pinned, so results are repeatable).
export function listCommits(repo, since, until, from = 'HEAD') {
  const out = git(repo, [
    'log', from, '-m', '--no-renames', `--since=${since}`, `--until=${until}`,
    '--name-status', '--format=%x1e%H%x1f%P%x1f%s',
  ]);
  const commits = [];
  for (const record of out.split('\x1e').slice(1)) {
    const [header, ...rest] = record.split('\n');
    const [hash, parents, subject] = header.split('\x1f');
    const files = rest
      .filter(Boolean)
      .map((line) => {
        const [status, path] = line.split('\t');
        return { status, path };
      });
    commits.push({ hash, parents: parents.split(' ').filter(Boolean), subject, files });
  }
  // With -m a merge is listed once per parent; keep the first listing only.
  const seen = new Set();
  const unique = commits.filter((c) => !seen.has(c.hash) && seen.add(c.hash));
  const counts = new Map();
  for (const c of unique) counts.set(c.subject, (counts.get(c.subject) ?? 0) + 1);
  return unique.map((c) => ({ ...c, duplicateSubject: counts.get(c.subject) > 1 }));
}
