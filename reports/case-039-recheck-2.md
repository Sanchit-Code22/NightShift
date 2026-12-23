# Report: case-039

Run: case-039-20261223072209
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
The bug is fixed. `.crew/repro.mjs` now passes, and the 1967 tests in the `test:specs` and `test:unit` runs all pass. The `test:specs` tail showed no failures, and `test:unit` reported 0 failed.

**Cause:** `Tokenizer.blockquote` handles a lazy line (one with no `>`) by splitting the blockquote's lines into groups. When the last token inside the blockquote was a `table`, no branch handled that case, so the loop kept going. The lazy line `not quoted` was then lexed into the blockquote as a paragraph. A table can't take lazy continuation lines, so that line should end the blockquote.

**Fix:** in `src/Tokenizer.ts`, I added `table` to the token types that end the blockquote loop (`code`, `heading`, `hr`, `html`). The lazy line is then left for the outer lexer, which makes it a separate paragraph.

I didn't run the full `npm test` (lint, types, UMD/CJS checks).

The bug is fixed. I re-ran the checks as a single command (`npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs`), and it exited 0. That covers the build, the spec tests, the unit tests and `.crew/repro.mjs`. I didn't run lint, the type check or the UMD/CJS checks from the full `npm test`.

**Cause:** in `Tokenizer.blockquote`, a lazy line (one with no `>`) after a table inside a blockquote was lexed back into the blockquote as a paragraph. A table can't take lazy continuation lines, so that line should end the blockquote.

## Fix
Branch crew/case-039-20261223072209, commit 9ab756419ce0631d3b00228283451deb29fbebb7.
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

The fix held against everything I tried, apart from one oddity in list items. It already existed for other block types and isn't related to the fix.

- **Reported input:** it now gives the expected HTML. Each table sits in its blockquote with `<tbody>` and `</table>` intact, and "not quoted" is a paragraph after the blockquote. Only the whitespace between tags differs, which the comparison ignores.
- **Plain table without a blockquote:** `not table` after the last row becomes a table row, as GFM specifies.
- **Lazy `> more` line:** it becomes a row inside the blockquote, which is correct.
- **Table followed by something other than a plain line:** `> para` after a `> ` blank line, `---`, `# h`, `- x`, a code fence, and a blank line each end the table correctly.
- **Table rows:** four-row tables, a table with no leading pipes, and `>|` with no space after `>` all render correctly.
- **Nested blockquotes:**
  - `> > table` followed by a plain line gives a table inside two blockquotes, with the line after them.
  - `> > table` followed by `> foo` puts `foo` in the outer blockquote only.
  - A nested `> > nested` followed by a plain line gives the same output as an ordinary paragraph would.
- **Odd case:** in `- > | a | b |…` followed by a plain `foo` line, `foo` lands inside the list item. The same happens with a code fence in a blockquote in a list item, and `- > a\n  > b\nfoo` also pulls `foo` into the blockquote paragraph. So this comes from how list items handle lazy lines, not from the table fix.

The probe scripts are in `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
