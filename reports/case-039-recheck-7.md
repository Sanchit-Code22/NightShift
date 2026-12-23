# Report: case-039

Run: case-039-20261223153618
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
The bug is fixed. `.crew/repro.mjs` now prints PASS, and the spec tests (1967) and unit tests (223) all pass. I didn't run lint or the type checks.

**Cause:** `Tokenizer.blockquote()` lets a line without a `>` marker continue a blockquote when it follows certain block types. A paragraph, nested blockquote or list can take it. A code block, heading, hr or html block ends the quote instead. A table wasn't in that second group. So when a table was the last token in a quote, the unquoted line "not quoted" was folded into the quote as a lazy continuation, which is why it appeared inside `<blockquote>`.

**Fix:** in `src/Tokenizer.ts`, I added `'table'` to the list of last-token types that end the blockquote. The unquoted line is now parsed as a separate paragraph after the quote.

I built with `npm run build:esbuild` for the checks. I didn't edit `lib/` by hand.

## Fix
Branch crew/case-039-20261223153618, commit e3d74db880f28cdfa75efab0542b10cf4959c233.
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

I couldn't break the fix. I rebuilt with `npm run build:esbuild`, and the repo had no uncommitted changes, so I tested the built `lib/` as it stands. Probe script: `.crew/probe/a.mjs`.

- **Reported input:** all three blockquote tables now close inside their blockquote, and "not quoted" renders as a paragraph after it. That matches the expected output, including the doubly nested case.
- **Other inputs I tried:**
  - A quoted table followed by a blank line and a paragraph.
  - A quoted table followed by an unquoted `| e | f |` line. The line becomes a paragraph outside the table.
  - A quoted table followed by an unquoted `# h`, a code fence and `---`. Each ends the table and renders as its own block.
  - A quoted table followed by a quoted plain line. That line becomes a table row, as in a table outside a quote.
  - A nested table followed by `> back` and a lazy line. They become a paragraph in the outer blockquote.
  - A table inside a quoted list item, followed by a lazy line. The lazy line becomes a table row inside the list item.
  - A table outside any quote, followed by a plain line or a blank line plus a paragraph. Behavior is unchanged.

The only output I'm unsure of is the lazy line inside the quoted list item becoming a table row. It matches how a table outside a quote treats a following plain line, and I haven't checked it against the GFM reference.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
