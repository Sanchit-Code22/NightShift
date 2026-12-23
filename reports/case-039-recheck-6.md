# Report: case-039

Run: case-039-20261223140256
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
The bug is fixed. A table inside a blockquote no longer swallows the lazy line after it.

**Cause:** `Tokenizer.blockquote` accepts a following unquoted line as a continuation of the blockquote. It only stopped doing that when the last token inside was a code block, heading, hr or html block. A GFM table also can't be continued lazily, so "not quoted" was pulled into the blockquote instead of becoming its own paragraph.

**Fix:** I added `table` to that list in `src/Tokenizer.ts`. The continuation now ends there, and the line becomes a separate paragraph after the blockquote.

`.crew/repro.mjs` now prints PASS. The spec suite passed, and all 1967 unit tests passed. I didn't run lint or the type checks.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, spec suite and unit tests all pass with the fix.

## Fix
Branch crew/case-039-20261223140256, commit 54f9bf9d932ee2077ba7192c3ba832002fa74895.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 10b98710..3ee78c52 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -260,8 +260,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
         const lastToken = tokens.at(-1);
 
-        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html') {
-          // blockquote continuation cannot be preceded by a code block, heading, hr or html block
+        if (lastToken?.type === 'code' || lastToken?.type === 'heading' || lastToken?.type === 'hr' || lastToken?.type === 'html' || lastToken?.type === 'table') {
+          // blockquote continuation cannot be preceded by a code block, heading, hr, html block or table
           break;
         } else if (lastToken?.type === 'blockquote') {
           // include continuation in nested blockquote

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now produces the expected HTML for all three cases: a plain quote, a quote without outer pipes, and a nested `> >` quote. Each is followed by `<p>not quoted</p>` outside the blockquote.

The spec suite passed all 1967 tests. The unit-test command also exited 0, but I didn't read its pass counts. I ran my probes in `.crew/probe/a.mjs`.

The other inputs I tried gave sensible output:
- **Blank line after the table:** the quote closes and the paragraph follows outside it.
- **Heading, fenced code block or nested `>` after the table:** the table closes correctly.
- **Header row only, then a lazy line:** the table has a header and no body, and the paragraph follows outside the quote.
- **A line with no pipes right after the last row, inside the quote:** it becomes a table row. This matches how an unquoted table already behaves.
- **Table inside a list item, with or without a quote, followed by a lazy line:** the lazy line becomes a table row. I didn't compare this with the pre-fix build or with cmark-gfm, so it's the one result I can't call correct or incorrect.
- **`gfm: false`:** the quote holds a plain paragraph, as before.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
