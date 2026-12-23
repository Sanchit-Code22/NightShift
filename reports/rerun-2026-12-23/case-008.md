# Report: case-008

Run: case-008-20261222213052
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
FAIL: output differs
expected: "<ul>\n<li><ul>\n<li></li>\n</ul>\nfoo</li>\n</ul>\n<ul>\n<li><ul>\n<li>a</li>\n</ul>\n<h1>heading</h1>\nbar</li>\n</ul>\n<ul>\n<li><ul>\n<li>a</li>\n</ul>\n<hr>\nbaz</li>\n</ul>\n<ol>\n<li><ul>\n<li>a</li>\n</ul>\n<pre><code>code\n</code></pre>\nqux</li>\n</ol>\n<blockquote>\n<ul>\n<li><ul>\n<li></li>\n</ul>\nquux</li>\n</ul>\n</blockquote>\n"
actual:   "<ul>\n<li><ul>\n<li></li>\n</ul>\n<p>foo</p>\n</li>\n</ul>\n<ul>\n<li><ul>\n<li>a</li>\n</ul>\n<h1>heading</h1>\n<p>bar</p>\n</li>\n</ul>\n<ul>\n<li><ul>\n<li>a</li>\n</ul>\n<hr>\n<p>baz</p>\n</li>\n</ul>\n<ol>\n<li><ul>\n<li>a</li>\n</ul>\n<pre><code>code\n</code></pre>\n<p>qux</p>\n</li>\n</ol>\n<blockquote>\n<ul>\n<li><ul>\n<li></li>\n</ul>\n<p>quux</p>\n</li>\n</ul>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is abb5667bfe; older ones cannot be built).

## Cause
The bug is fixed: `node .crew/repro.mjs` now prints PASS, and the spec suite (2065 tests) and unit tests (290) all pass. I didn't run lint, the type check or the UMD/CJS tests.

**Cause:** `Lexer.blockTokens` ends by setting `state.top = true`. A list item's contents are lexed with `top = false`, which keeps text tight instead of wrapping it in `<p>`. When an item started with a nested list (`- -`, `* - a`, and so on), the inner list's lexing reset `top` to `true`. The text after it (`foo`, `bar`, `baz`, `qux`, `quux`) was then turned into a paragraph.

**Fix:** in `Tokenizer.list` (`src/Tokenizer.ts`), I save `state.top` before the loop that lexes the items. I restore it right after the loop, so a nested list no longer changes the parent item's state.

## Fix
Branch crew/case-008-20261222213052, commit 77d4cc38b86263a6dea45a66ebef638df3bdca38.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bd8c0a34..55591709 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -645,6 +645,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       // First pass: tokenize items and finalize list.loose from spacers before placing checkboxes
       // Where each item's inline queue entries start, so the checkbox is removed from its own text
       const queueStarts: number[] = [];
+      const outerTop = this.lexer.state.top;
       for (const item of list.items) {
         this.lexer.state.top = false;
         queueStarts.push(this.lexer.inlineQueue.length);
@@ -658,6 +659,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           list.loose = hasMultipleLineBreaks;
         }
       }
+      // blockTokens leaves top true; a nested list must not leak that to its parent item
+      this.lexer.state.top = outerTop;
 
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output for all five blocks: the `- -`, `* - a` with heading, `+ - a` with `***`, `1. - a` with a fenced code block, and the blockquote case. I rebuilt with `npm run build:esbuild` and ran the probes from `.crew/probe/a.mjs`.

I also tried 16 related inputs, and each output matched what I'd expect from CommonMark:
- **Nested lists:** a tight nested list followed by a lazy `foo` continuation, a triple-nested list, and an outer list followed by `- b`.
- **Blank lines:** a blank line before `foo` or `bar` gives a `<p>` only where the paragraph is a direct child of the outer item.
- **Siblings and other blocks:** a nested sibling item followed by `foo`, a nested `1.` ordered list, `>` blockquote content after the nested item, and a hard line break.
- **Task list and table:** `- [ ] - a` and a GFM table inside the nested item both render sensibly. In the table case the lazy `foo` becomes a table row, which is normal GFM behaviour and not a regression.

`git diff` showed no uncommitted changes under `src`, so I couldn't review a diff and tested the built behaviour only. I did not run the repo's test suites.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 58 s.
