// Finds the entry file of the @markedjs/testutils package installed in a marked checkout.
// Older versions use src/index.js (package.json 'main'), newer ones lib/index.js.
import { readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

const pick = (value) => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return pick(value.import) ?? pick(value.default);
  return undefined;
};

export function testutilsEntry(checkout) {
  const dir = resolve(checkout, 'node_modules', '@markedjs', 'testutils');
  let pkg = {};
  try {
    pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) ?? {};
  } catch {}
  const ex = pkg.exports;
  const rel = pick(typeof ex === 'string' || ex?.['.'] === undefined ? ex : ex['.']) ?? (typeof pkg.main === 'string' ? pkg.main : undefined) ?? 'lib/index.js';
  const file = resolve(dir, rel);
  if (!file.startsWith(dir + sep)) throw new Error(`testutils entry escapes its package folder: ${rel}`);
  return file;
}
