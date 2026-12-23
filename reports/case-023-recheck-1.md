# Report: case-023

Run: case-023-20261222230703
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
The repro now passes, and the spec suite passes (2017 tests). I ran `test:unit` too, but its output was filtered to nothing, so I have no unit-test result.

**Cause:** Commit 23b1706 made `Renderer.code` skip the trailing newline whenever the token text was empty. That fixed a truly empty fence (`` ```\n``` ``), but it also hit a fence containing one blank line (`` ```\n\n``` ``). That input should render as `<pre><code>\n</code></pre>`. The fence regex captures `undefined` for the first case and `''` for the second. The tokenizer collapsed both to `''`, so the renderer couldn't tell them apart.

**Fix:** In `src/Tokenizer.ts`, `fences` now sets the token text to `'\n'` when the captured content is `''`. The renderer then adds its newline as before. A truly empty fence still renders as `<pre><code></code></pre>`, so the fixture the commit added still passes.

I rebuilt `lib/` with `npm run build:esbuild`. `lib/` is git-ignored and should stay out of commits.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The earlier repro run also printed `PASS`.

## Fix
Branch crew/case-023-20261222230703, commit f2bbf8e7ba81844359400d8d4ff84d291fdd9a3f.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..40bbee95 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] is '' for a block holding a single blank line (content is a newline) and undefined for an empty block
+      const text = cap[3] === '' ? '\n' : indentCodeCompensation(raw, cap[3] || '', this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it with any new input that used to work or that is a close variant of the reported one.

I ran 20 inputs through `new Marked({renderExact:true,silent:true})` after `npm run build:esbuild`. The script is `.crew/probe/a.mjs`.

**Fix under test:** commit `f2bbf8e7` changes one line in `src/Tokenizer.ts`. A fence with exactly one blank line now gets the code text `'\n'` (when `cap[3] === ''`).

**Correct outputs:**
- The reported input gives `<pre><code>\n</code></pre>\n`. The variant with no trailing newline gives the same, and so does an unclosed fence followed by a blank line.
- Variants that used to work are unchanged:
  - An empty fence gives `<pre><code></code></pre>`, with and without a closing fence.
  - Normal content gives `a\n`.
  - A leading blank line gives `\na\n`.
  - A trailing blank line gives `a\n`.
  - A line of three spaces is kept as `   \n`.
  - Indented-code blocks are unchanged.
- The fix also works for `~~~` fences, an info string (`js`), CRLF line endings, an indented fence, and fences inside a blockquote or list item.
- Text after the block still renders normally.

**Remaining divergences:** two cases don't match CommonMark, though both look like they predate this fix.
- A fence with two blank lines gives one `\n`. CommonMark would give `\n\n`.
- An indented fence whose only line is whitespace gives an empty `<code>`. CommonMark would give `\n`.

I didn't confirm that these predate the fix. Neither is the reported symptom.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
