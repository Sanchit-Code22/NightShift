# Report: case-023

Run: case-023-20261223103822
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
The repro now passes, and the spec and unit tests pass (2017 tests, 0 failures).

**Cause:** commit 23b1706 changed `Renderer.code` to emit no newline when `text` is empty. A fenced block holding one blank line (`` ```\n\n``` ``) also tokenized to `text: ""`. It therefore rendered as `<pre><code></code></pre>` instead of keeping its newline.

**Fix:** in `Tokenizer.fences` (`src/Tokenizer.ts`), the capture group `cap[3]` is `undefined` for a truly empty fence and `""` for a fence with one blank line. The tokenizer now sets `text` to `"\n"` in the blank-line case. That renders as `<pre><code>\n</code></pre>`. A truly empty fence still renders as `<pre><code></code></pre>`, so the existing `empty_code_block` spec still passes.

Side effect: for that blank-line case the token's `text` is now `"\n"` rather than `""`.

The bug is fixed. I re-ran the checks as a single chain with no pipe: `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs`. It exited 0, so the build, spec tests, unit tests and `.crew/repro.mjs` all pass.

**Cause:** a fenced block holding one blank line (`` ```\n\n``` ``) produced `text: ""`, the same as an empty fence. Since commit 23b1706, `Renderer.code` adds no newline when `text` is empty, so the blank line was lost.

**Fix:** `Tokenizer.fences` now sets `text` to `"\n"` when the capture group `cap[3]` is `""`, which is the blank-line case. That renders as `<pre><code>\n</code></pre>`. A truly empty fence still renders with no newline. The only side effect is that the token's `text` for that case is now `"\n"` instead of `""`.

## Fix
Branch crew/case-023-20261223103822, commit 178f82c73bee372dc7b7b1b3284984a837ae2f5d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..66b2f45c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] is undefined for a truly empty block and '' for one blank line
+      const text = indentCodeCompensation(raw, cap[3] === '' ? '\n' : cap[3] || '', this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported input and for the variants I tried. I built with `npm run build:esbuild` and ran probes in `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

**Reported case:** `` ```\n\n``` `` now gives `<pre><code>\n</code></pre>\n` with `{"renderExact":true,"silent":true}`.

**Variants that came out right:**
- The same input without the trailing newline, or with only an unclosed fence (`` ```\n\n ``).
- `~~~` fences and fences indented by two spaces.
- A fence with an info string (`` ```js ``), which keeps `class="language-js"`.
- Fences inside a blockquote and inside a list item.
- A line holding only a space (`` ```\n \n``` ``), which keeps the space.
- A four-backtick fence containing a three-backtick line.
- A blank line before or after content (`\na` and `a\n`).
- A CRLF blank line.
- Text after the fence, which still renders as `<p>text</p>`.
- Indented code (`    a\n\n    b`), which is unchanged.
- An empty fence with no blank line (`` ```\n``` ``), which still gives `<pre><code></code></pre>`.

**One oddity, almost certainly not caused by the fix:** several trailing blank lines inside a fence lose one newline compared with CommonMark.
- Two blank lines (`` ```\n\n\n``` ``) give `<pre><code>\n</code></pre>`. CommonMark gives `\n\n`.
- Three blank lines give `\n\n`, so the output is always one newline short from two blank lines up.
- `` ```\na\n\n\n``` `` gives `a\n\n`, where CommonMark gives `a\n\n\n`.

I couldn't check against the pre-fix build, because I'm not allowed to change files, so I haven't confirmed it was already there. It's outside the reported input, and the project prioritises speed over spec edge cases.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 70 s.
