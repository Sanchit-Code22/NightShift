// The repro test the crew writes into <workspace>/.crew/repro.mjs.
// Exit 0: the output is as expected. Exit 1: the output differs (the bug).
// Exit 125: it could not run (build or crash), so git bisect skips the commit.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const workspace = dirname(here);
const spec = JSON.parse(readFileSync(join(here, 'case.json'), 'utf8'));

// Same rule as the case: ignore whitespace between tags, attribute order, self-closing slashes.
function normalize(html) {
  const withTags = html.replace(/<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi, (_, tag, attrs) => {
    const pairs = [...attrs.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)]
      .map((m) => `${m[1].toLowerCase()}="${m[2] ?? m[3] ?? m[4] ?? ''}"`)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return `<${tag.toLowerCase()}${pairs.map((p) => ' ' + p).join('')}>`;
  });
  return withTags.replace(/>\s+</g, '><').trim();
}

let actual;
try {
  const { Marked } = await import(pathToFileURL(join(workspace, spec.libEntry)).href);
  actual = await new Marked(spec.options).parse(spec.input);
} catch (error) {
  console.error(`repro could not run: ${error?.message ?? error}`);
  process.exit(125);
}

const same = spec.comparison === 'exact' ? actual === spec.expectedOutput : normalize(actual) === normalize(spec.expectedOutput);
console.log(same ? 'PASS: output is as expected' : `FAIL: output differs\nexpected: ${JSON.stringify(spec.expectedOutput)}\nactual:   ${JSON.stringify(actual)}`);
process.exit(same ? 0 : 1);
