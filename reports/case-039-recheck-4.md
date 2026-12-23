# Report: case-039

Run: case-039-20261223094550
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
**Cause:** The blockquote regex lets a paragraph continue lazily, so the unquoted line "not quoted" was included in the match. `Tokenizer.blockquote` then re-lexed that leftover line and appended it to the blockquote. Only the paragraph case should absorb continuation lines. The code already stops after a code block, heading, hr or html block, but not after a table. That left the `<p>not quoted</p>` inside the `<blockquote>`.

**Fix:** In `src/Tokenizer.ts`, I added `table` to the last-token types that end a blockquote continuation. The unquoted line is then tokenized outside the blockquote.

`node .crew/repro.mjs` exits 0 after `npm run build:esbuild`. The spec suite passes (1967 tests, 0 failures) and the unit suite passes (223 tests, 0 failures). I did not run lint, type checks or the full `npm test`.

## Fix
Branch crew/case-039-20261223094550, commit b5ee99ad941d5ae3a9facd120e0f32f3d02f7fbd.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran the probes in `.crew/probe/a.mjs`.

- **Original input:** all three blockquote tables now close before `<p>not quoted</p>`, and the output matches the expected HTML.
- **Blockquote edge cases:** the table stays inside the blockquote and the following block ends up in the right place for each of these:
  - a table followed by a nested `>`, a list item, a heading, a horizontal rule, a fenced code block, or a separate blockquote after a blank line
  - a table with two body rows followed by lazy text
  - a header and delimiter row only, followed by lazy text
  - an empty `>` line, then a table, then a paragraph
- **Lazy row:** in `> | a | b |…` followed by a bare `| 3 | 4 |` line, the lazy line becomes `<p>| 3 | 4 |</p>` outside the blockquote. That is correct for a blockquote.
- **Unquoted tables:** these are unchanged. A plain table followed by a non-blank line still takes that line as a row. A blank line ends it as before. A table inside a list item behaves the same way.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
