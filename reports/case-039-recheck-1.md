# Report: case-039

Run: case-039-20261222232842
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
The bug is fixed. The repro prints PASS and exits 0, and the spec suite passes (1967 tests, 0 failures). The unit-test command printed no pass/fail summary, so I can't vouch for it. I didn't run lint or the type check.

**Cause:** `Tokenizer.blockquote` lets lazy continuation lines (lines with no `>` marker) join the quote. It already stopped this after a code block, heading, hr or html block. A table is not a paragraph, so a line after it can't be a lazy continuation. The bare line `not quoted` was therefore pulled into the blockquote after the table.

**Fix:** In `src/Tokenizer.ts` (line 263), I added `table` to the token types that end blockquote continuation. The trailing line now falls out of the quote and is parsed as its own paragraph.

I didn't commit anything.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0 with the validation verdict confirmed_pass. That covers the build, the spec suite and the unit tests. The repro had already printed PASS and exited 0 in the earlier run. I haven't run lint or the type check.

## Fix
Branch crew/case-039-20261222232842, commit c50faeab3a8cbc205308ca116679a8aefa2f286f.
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

I couldn't break the fix. I built with `npm run build:esbuild` and probed it with `.crew/probe/a.mjs`.

- **Reported input:** all three blockquote tables now render inside the `<blockquote>`, and "not quoted" is a separate `<p>` after each one.
- **Table followed by a non-quoted line:** the line ends the table instead of being absorbed into the quote. This held for a plain paragraph, a heading, a fence, a horizontal rule and a stray `| x | y |` line. A table nested two quotes deep followed by `> not` puts the `<p>` in the outer quote, which is correct.
- **Unchanged behaviour:**
  - A table without a blockquote still renders correctly.
  - A `> text` line directly after a quoted table still becomes a table row.
  - A lazy line after a table inside a list item, or after an unquoted table, still becomes a row. This matches the usual GFM behaviour, and I didn't compare it against the pre-fix build.
  - A paragraph before the quoted table is unaffected.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 50 s.
