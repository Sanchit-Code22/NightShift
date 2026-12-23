# Report: case-039

Run: case-039-20261222221315
Outcome: **solved** (fixed on attempt 1)
Confidence: **80 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
iffers
expected: "<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n<p>not quoted</p>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n<p>not quoted</p>\n<blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n</blockquote>\n<p>not quoted</p>\n"
actual:   "<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<table>\n<thead>\n<tr>\n<th>abc</th>\n<th>def</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>bar</td>\n<td>baz</td>\n</tr>\n</tbody></table>\n<p>not quoted</p>\n</blockquote>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 244941a192; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now exits 0 and prints "PASS: output is as expected". `test:specs` passes all 1967 tests, and the unit test run shows no failures.

**Cause:** `Tokenizer.blockquote` handles a lazy continuation line (one with no `>`) differently depending on the last token inside the quote. It stops for code, heading, hr and html. A table was missing from that list. After a table, the loop re-parsed `not quoted` as part of the blockquote, so it ended up inside the quote as a paragraph.

**Fix:** In `src/Tokenizer.ts`, I added `table` to that list of token types (one line). The blockquote now ends after the table, and `not quoted` becomes a top-level paragraph.

I did not run lint, the types check or the full `npm test`. The last two lines of the combined command's output were the unit-test summary, so I haven't seen its pass/fail lines separately.

I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, spec tests and unit tests all pass with the fix in `src/Tokenizer.ts`.

The earlier repro check also passed (`node .crew/repro.mjs` exited 0). I haven't run lint, the types check or the full `npm test`.

## Fix
Branch crew/case-039-20261222221315, commit e9061a679114026ad2cb5b215900037fc03e0a5a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 10b98710..d765a093 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -260,7 +260,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         const lastToken = tokens.at(-1);
 
-        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html') {
+        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html' || lastToken?.type === 'table') {
           // blockquote continuation cannot be preceded by a code block, heading, hr or html block
           break;
         } else if (lastToken?.type === 'blockquote') {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 10 inputs from `.crew/probe/a.mjs`. All of them gave HTML that matches the expected structure.

- **Reported input:** all three blockquoted tables (pipe-wrapped, pipeless, and nested `> >`) now end before `<p>not quoted</p>`.
- **Table in a quote, then a blank line and a paragraph:** the paragraph lands outside the quote.
- **Table in a quote, then a `>` blank line and `> text`:** the paragraph stays inside the quote.
- **`> more` row after the table:** it becomes a table row, which is correct.
- **`# h` right after a quoted table:** the heading is outside the quote.
- **`> > | 3 | 4 |` right after the quoted table:** it opens a nested quote containing a paragraph.
- **Pipeless table with a lazy line after it:** the lazy line goes outside the quote.
- **Top-level tables (no quote):** unchanged. A directly following line still becomes a row, and a blank line then a paragraph still ends the table.
- **Table inside a list item:** a following unindented line is still absorbed as a row. I didn't compare this against the pre-fix build, so it may predate the fix, and I didn't check what the spec expects.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 53 s.
