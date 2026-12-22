// The command line of the case builder.
//   --max=N              how many new cases (default 3)
//   --since=YYYY-MM-DD   --until=YYYY-MM-DD   commit date range (default: 2026)
//   --start=N            number of the first new case
//   --append             keep cases/ and answers/, and add new cases after them
import { isCaseId } from './crew/ids.js';

export const MAX_CASE_NUMBER = 999;

const valueOf = (argv, name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

function dateOf(argv, name, fallback) {
  const text = valueOf(argv, name) ?? fallback;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : undefined;
  if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== text) {
    throw new Error(`--${name} must be a date YYYY-MM-DD (got "${text}")`);
  }
  return text;
}

export const caseId = (number) => `case-${String(number).padStart(3, '0')}`;

// existing: the names in cases/. Without --append they are wiped, so numbering starts at 1.
export function parseBuildOptions(argv, existing) {
  const append = argv.includes('--append');
  const since = dateOf(argv, 'since', '2026-01-01');
  const until = dateOf(argv, 'until', '2027-01-01');
  if (since >= until) throw new Error(`--since (${since}) must be before --until (${until})`);
  const max = Number(valueOf(argv, 'max') ?? 3);
  const taken = existing.filter(isCaseId).map((id) => Number(id.slice('case-'.length)));
  const next = append ? Math.max(0, ...taken) + 1 : 1;
  const start = Number(valueOf(argv, 'start') ?? next);
  if (!Number.isInteger(start) || start < 1 || start > MAX_CASE_NUMBER) {
    throw new Error(`the first case number must be 1 to ${MAX_CASE_NUMBER} (got ${valueOf(argv, 'start') ?? next})`);
  }
  // An appended case must never replace one that is there.
  if (append && taken.some((n) => n >= start)) {
    throw new Error(`--start=${start} would overwrite existing cases; use --start=${next} or higher`);
  }
  const rejectedName = append ? `rejected-${since}-${until}.json` : 'rejected.json';
  return { append, since, until, max, start, rejectedName };
}
