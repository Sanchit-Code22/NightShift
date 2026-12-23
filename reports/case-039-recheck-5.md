# Report: case-039

Run: case-039-20261223110042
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, the spec tests pass (1967 of 1967), and unit tests report no failures. I didn't run lint or the type checks.

**Cause:** In `Tokenizer.blockquote`, the blockquote regex lets an unquoted line like `not quoted` continue the quote lazily, so it was captured as part of the quote. The code then splits the captured lines at the first line without a `>` and re-lexes the rest. When the last token before that split was a table, the code didn't stop there, and the unquoted line was parsed inside the blockquote. A table is not a paragraph, so it can't be lazily continued.

**Fix:** In `src/Tokenizer.ts` I added `table` to the token types (code, heading, hr, html) that end a blockquote continuation. The unquoted line now falls out of the blockquote and becomes its own paragraph.

I didn't change any test files.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so both test suites pass after the change. The earlier run of `.crew/repro.mjs` printed PASS and exited 0.

The cause and fix are as I described before. `Tokenizer.blockquote` didn't stop at a table, so an unquoted line after a quoted table was parsed inside the blockquote. I added `table` to the token types that end the continuation in `src/Tokenizer.ts`.

I didn't run lint or the type checks.

## Fix
Branch crew/case-039-20261223110042, commit 1aa1759d2cf7d64494c1a234deb944d97ff23fd7.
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

I couldn't break the fix. I ran 14 extra inputs through `new Marked({silent:true}).parse` after `npm run build:esbuild`. My first probe script printed the same output many times, so I compared whitespace-stripped output instead.

- **Original input:** all three tables are closed inside their blockquotes, and `<p>not quoted</p>` comes out after each blockquote. This matches the expected output.
- **Fix cases that came out right:**
  - A quoted table followed by an unquoted lazy line gives a table inside the blockquote, then `<p>lazy</p>`.
  - Blank-line, heading, `---`, and fenced-code endings all end the table correctly.
  - A header-only table (`> | a | b |` plus separator, then `lazy`) works.
  - Tight `>|` markers work.
  - A nested table inside a blockquote that already has a table closes both correctly.
  - A quoted row `> more` becomes a table row, which is normal GFM behaviour.
- **Top-level tables:** an unquoted table followed by `not quoted` still absorbs that line as a row. I think that is the original GFM-style behaviour, and it is unrelated to blockquotes.
- **List-nested tables:** `- | a | b |…` followed by an unindented `lazy`, with or without a `>` prefix, puts `lazy` inside the table as a row. Strict GFM would end the list there. I didn't confirm whether this predates the fix, because I wasn't allowed to modify or revert the code. It is outside the reported case.

`git diff` against HEAD showed no changes under `src`, so I couldn't inspect the patch itself.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
