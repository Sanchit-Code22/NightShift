# Report: case-039

Run: case-039-20261223083509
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
The bug is fixed: `.crew/repro.mjs` now exits 0, and the spec tests pass (1967 pass, 0 fail). The `npm run test:unit` output was filtered by a `grep` that matched nothing, so I haven't seen a unit-test result. The command also exited 1 overall, with one sandbox refusal reported. I didn't rerun it, so I haven't confirmed that the failure comes from the sandbox.

**Cause:** In `Tokenizer.blockquote`, a lazy line after a table inside a blockquote was lexed into the same blockquote as a paragraph. Only code, heading, hr and html tokens stopped that continuation.

**Fix:** In `src/Tokenizer.ts`, a table as the last token now also ends the continuation. The lazy line stays outside the blockquote and becomes its own paragraph.

I didn't change any tests.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites both pass. `node .crew/repro.mjs` also exits 0.

The cause and fix are as in my earlier answer. A lazy line after a table inside a blockquote was being pulled into the blockquote as a paragraph. In `src/Tokenizer.ts`, a table as the last token now ends the continuation, so the line becomes its own paragraph after the blockquote.

## Fix
Branch crew/case-039-20261223083509, commit a3fe38e93c557c3613cb72d8621fdffc6ad4b428.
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

I couldn't break the fix. The reported input now produces the expected output: each table sits inside its blockquote, and `not quoted` falls outside it. This holds for the single-quote, headerless-pipe (`abc | def`) and double-quote variants.

I also tried these cases:
- A blockquoted table followed by a blank line, a heading, an indented code block, or end of input.
- A quoted table with a trailing `> text` row, which stays a table row, as GFM requires.
- A quoted paragraph followed by a table, then a lazy line.
- A table followed by a nested quote (`> > nested`).
- A table inside a quoted list item, and a quoted table inside a list item.
- A lazy line that looks like a table row (`x | y`), which ends the table and becomes a paragraph.
- A header-only quoted table followed by a lazy line.
- An unquoted table, whose behaviour is unchanged.

One oddity: in a list item (`- | a | b |` with an unindented `not` after it), `not` is absorbed as a table row. I could not compare against the pre-fix build, so I can't say whether this is new, and it is a separate case from the blockquote bug. The `git diff` for `src/` was empty, so the fix is already committed.

My only changes are the probe scripts in `.crew/probe/`. I also ran `npm run build:esbuild`, which rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 66 s.
