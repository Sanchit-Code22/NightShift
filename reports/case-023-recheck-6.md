# Report: case-023

Run: case-023-20261223133628
Outcome: **solved** (fixed on attempt 1)
Confidence: **100 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<pre><code>\n</code></pre>\n"
actual:   "<pre><code></code></pre>\n"
```

## Time of death
Commit 23b1706a0e19e354d0dd0e82ba93fb73e11c6f5c ("fix: do not add a newline to an empty code block (#4073)"), verified: the test fails here and passes at its parent.

## Cause
The fix is in and verified, so I'm only writing up the result now.

**Cause:** Commit 23b1706 made `Renderer.code` return no newline whenever the token text was empty. A fenced block with one blank line (`` ```\n\n``` ``) also produces empty text. It therefore rendered `<pre><code></code></pre>` instead of `<pre><code>\n</code></pre>`. A truly empty block (`` ```\n``` ``) has the same empty text, so the text alone can't tell the two apart.

**Fix:** In `src/Renderer.ts`, `code()` now also looks at `raw`. If the text is empty but `raw` has a blank line inside the fences (`\n\n`), it renders a single newline. A truly empty block still renders with no newline, as `test/specs/new/empty_code_block` expects.

**Checks:**
- `node .crew/repro.mjs` passes.
- The spec tests pass (2017 pass, 0 fail).
- The unit tests pass (244 pass, 0 fail).
- I didn't run lint or the type check.

**Limitation:** The `raw` check is a heuristic. An unclosed fence followed by blank lines is an ambiguous case I didn't test, so it may render differently.

## Fix
Branch crew/case-023-20261223133628, commit f3b90505bdc61d7a56c15a128027be701046fc7c.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index fe617ace..9268905e 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -22,11 +22,12 @@ export class _Renderer<ParserOutput = string, RendererOutput = string> {
     return '' as RendererOutput;
   }
 
-  code({ text, lang, escaped }: Tokens.Code): RendererOutput {
+  code({ text, lang, escaped, raw }: Tokens.Code): RendererOutput {
     const langString = (lang || '').match(other.notSpaceStart)?.[0];
 
     // An empty code block has no content, so it must not gain a newline.
-    const code = text ? text.replace(other.endingNewline, '') + '\n' : '';
+    // A block containing only blank lines still renders a single newline.
+    const code = text || (raw && raw.indexOf('\n\n') !== -1 && !raw.startsWith('\n')) ? text.replace(other.endingNewline, '') + '\n' : '';
 
     if (!langString) {
       return '<pre><code>'

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't get a wrong output from the new inputs, and nothing that worked before changed.

I rebuilt with `npm run build:esbuild` and ran the probes in `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. They covered:

- **Target case:** the target input gives `<pre><code>\n</code></pre>\n` with `{"renderExact":true,"silent":true}`.
- **Fence variants:** all give the same `\n` output.
  - No trailing newline, `~~~` fences, indented fences, a language tag, CRLF line endings, and the same block followed by a paragraph.
  - Fences nested in a blockquote or a list item.
  - Two empty fenced blocks in a row.
  - An unclosed fence with a blank line.
- **Neighbours that stay as before:**
  - A truly empty fence still gives `<pre><code></code></pre>`.
  - A blank line followed by content gives `\na\n`.
  - Content followed by a blank line gives `a\n`.
  - A whitespace-only line gives `  \n`.
  - Indented code with a leading blank line is unchanged.
- **Other options:** `gfm:false` gives the same output as the target. `pedantic:true` parses fences as paragraphs, so the fix doesn't touch it.

One thing I noticed but don't count as breakage. Several blank lines inside a fence come out one newline short of CommonMark. Two blank lines give `\n` where CommonMark gives `\n\n`, and three give `\n\n`. The same off-by-one shows with content, for example `a\n\n\n` renders as `a\n\n`. It comes from the lexer stripping the last newline, not from the fix, and the specified case is correct.

The fix is the one-file change in `src/Renderer.ts` from commit `f3b90505`. I changed nothing outside `.crew/probe/`, apart from the rebuilt `lib/` output.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 99 s.
