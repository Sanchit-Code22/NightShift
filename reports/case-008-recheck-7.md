# Report: case-008

Run: case-008-20261223144626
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
The bug is fixed: `.crew/repro.mjs` now exits 0. The spec tests (2065 passed) and unit tests (290 passed) also pass with no failures. I didn't run lint or the type checks.

**Cause:** `Lexer.blockTokens` sets `state.top = true` when it finishes. The list tokenizer sets `top = false` before it lexes each item, so that item text stays a `text` token instead of a paragraph. When an item started with a nested list, the inner list's `blockTokens` call reset `top` to `true`. The rest of the outer item (`foo`, `bar` and so on) was then lexed with `top` true, so it became a `<p>`.

**Fix:** In `src/Tokenizer.ts`, the list tokenizer now saves `state.top` before its item-tokenizing loop and restores it after the loop. That keeps `top` false for the rest of the enclosing item after a nested list.

## Fix
Branch crew/case-008-20261223144626, commit b08cfe2bf780952ef50f1a52c1c349b7c6788943.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bd8c0a34..8028bf49 100644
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
+      // blockTokens resets top to true; restore it for the enclosing item
+      this.lexer.state.top = outerTop;
 
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it with `npm run build:esbuild` and probed it with scripts in `.crew/probe/`.

- **The change:** commit b08cfe2b adds two lines to `src/Tokenizer.ts`. They save `lexer.state.top` before the list-item loop and restore it afterwards. Previously the nested list left it `true`, which wrapped the trailing text in `<p>`.
- **The reported input:** all five cases (`- -`, `* - a` with a heading, `+ - a` with `***`, the `1.` case with a fenced code block, and the blockquote case) now give the expected output.
- **New inputs:** I tried about 35 variations, and all gave sensible output. They covered:
  - loose versus tight nesting
  - a blank line before the trailing text
  - several paragraphs after the nested list
  - nested lists three levels deep
  - lazy continuation inside blockquotes
  - task checkboxes
  - sibling items that each contain a nested list
  - tables, blockquotes and ordered lists inside the item
  - lists nested in blockquotes followed by a top-level paragraph, which shows `top` is restored correctly
- **Test suites:** the spec suite and the unit tests pass (2065 pass, 0 fail).

One oddity: `- - -\n  foo` renders `<hr><p>  foo</p>`. This comes from the `- - -` line parsing as a horizontal rule, which the fix doesn't touch.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 71 s.
