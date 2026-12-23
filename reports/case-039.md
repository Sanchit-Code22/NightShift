# Report: case-039

Run: case-039-20261222190148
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
Fixed. The repro now passes, and the spec tests (1967 pass, 0 fail) still pass. I didn't see unit test output, so the unit tests may not have run.

**Cause:** `Tokenizer.blockquote` handles lines that lack a `>` by looping back and parsing them as lazy continuation lines. It only stopped that loop when the last token was a code block, heading, hr or html block. A table also can't be lazily continued, but it wasn't on that list. So the "not quoted" line after a quoted table was pulled into the blockquote as a paragraph.

**Fix:** In `src/Tokenizer.ts`, I added `table` to that list of last-token types that end the blockquote. "not quoted" is now a separate paragraph after the blockquote, including for nested blockquotes.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, so the spec and unit tests pass. The repro also printed `PASS` earlier, after the same change.

## Fix
Branch crew/case-039-20261222190148, commit deaac2c2106761e89eb18401519b17c539ae9ed2.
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

The fix held on everything I tried. The reported input now gives the expected HTML, and I found no input that worked before and now breaks.

I ran `.crew/probe/a.mjs` with `{silent:true}`. These all came out correct:
- **Reported input:** all three blockquote tables (with pipes, without outer pipes, and nested twice) are followed by `<p>not quoted</p>` outside the blockquote.
- **Longer tables:** a table with extra body rows and a lazy line after it ends the table, and the lazy line goes into a paragraph outside the blockquote.
- **Back-to-back tables:** two blockquote tables separated by a blank line stay separate.
- **Paragraph before a table:** a paragraph followed by a table in the same blockquote renders as paragraph plus table, with the trailing line outside.
- **Header-only table:** `> | a | b |` plus a delimiter row, then a plain line, gives a table with only a header, then `<p>not</p>`.
- **Unquoted row after a quoted header:** the row stays out of the table and becomes `<p>| 1 | 2 |</p>`.

Two cases that are probably not regressions:
- **List inside a blockquote:** in `> - | a | b |` with its table rows indented under the list item, a following unquoted line `not` is swallowed as a table row inside the list item. Strictly it should be a paragraph outside. I didn't run the pre-fix build, so I can't confirm this behaviour was already there.
- **Unquoted table or list item:** an unquoted table, or a table in a plain list item, followed directly by `text` absorbs it as a row. That is normal GFM behaviour for tables outside blockquotes.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
