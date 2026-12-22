// Runs marked spec tests (markdown in, HTML out) and reports each result as JSON.
// Usage: node spec-harness.js <marked checkout> <folder with <name>.md/.html pairs>
//
// Each test ends in one of three states:
//   pass      the output matches the expected HTML
//   mismatch  marked ran fine but the output differs (a real bug symptom)
//   error     marked threw, or took more than 1 second (NOT a clean bug symptom)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testutilsEntry } from './testutils-entry.js';

const [checkout, specDir] = process.argv.slice(2).map((p) => resolve(p));
const load = (...parts) => import(pathToFileURL(join(checkout, ...parts)).href);

const { Marked } = await load('lib', 'marked.esm.js');
const { getTests, htmlIsEqual } = await import(pathToFileURL(testutilsEntry(checkout)).href);

const [tests] = await getTests([specDir]);
const results = [];

for (const [name, { specs }] of Object.entries(tests)) {
  for (const spec of specs) {
    const options = { ...(spec.options ?? {}) };
    if (options.silent === undefined) options.silent = true;
    const expected = spec.html ?? '';
    const rec = { name, options, input: spec.markdown, expected };
    try {
      const started = process.hrtime.bigint();
      const actual = await new Marked(options).parse(spec.markdown);
      const seconds = Number(process.hrtime.bigint() - started) / 1e9;
      rec.actual = actual;
      if (seconds > 1) {
        rec.status = 'error';
        rec.error = `took too long: ${seconds.toFixed(2)}s`;
      } else {
        // Same comparison rules as marked's own test runner.
        let same;
        if (options.renderOk) same = Boolean(actual);
        else if (options.renderExact) same = actual === expected;
        else if (spec.shouldFail) same = !htmlIsEqual(actual, expected);
        else same = htmlIsEqual(actual, expected);
        rec.status = same ? 'pass' : 'mismatch';
      }
    } catch (err) {
      rec.status = 'error';
      rec.error = String(err?.stack ?? err).slice(0, 500);
    }
    results.push(rec);
  }
}

process.stdout.write('\n@@RESULTS@@' + JSON.stringify(results));
