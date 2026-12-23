# Report: case-008

Run: case-008-20261223062740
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
The bug is fixed: `node .crew/repro.mjs` now exits 0. The spec suite (2065 tests) and unit suite (290) both pass with no failures. I didn't run lint or the type checks.

**Cause:** A list item's contents are lexed with `lexer.state.top = false`, which keeps the item's text as plain `text` (tight) instead of `<p>`. Lexing a nested list inside an item ends with `blockTokens` setting `top = true`. That value carried back into the outer item, so the text after the nested list (`foo`, `bar`, `baz`, `qux`, `quux`) became a paragraph.

**Fix:** In `src/Tokenizer.ts`, the list tokenizer now saves `state.top` before its item loop and restores it afterwards. `src/Lexer.ts` is unchanged.

My first attempt restored `top` in `Lexer.blockTokens` instead. It broke spec tests, so I reverted it.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own, with no pipe, and exited 0. `node .crew/repro.mjs` also exits 0. The spec and unit suites reported 0 failures earlier, and this run didn't change that. I didn't run lint or the type checks.

## Fix
Branch crew/case-008-20261223062740, commit 3fe0d3492ae987126cdce5f9a676d0ed76a03f8c.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bd8c0a34..30795064 100644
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
@@ -659,6 +660,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         }
       }
 
+      // a nested list must not leave top true for the rest of the enclosing item
+      this.lexer.state.top = outerTop;
+
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {
         const item = list.items[i];

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't break it with any of the new inputs I tried.

The reported input now gives the expected output exactly. That includes the `# heading`, `***`, fenced code and `> - -` variants, with no `<p>` around the trailing text. I ran this on a fresh `npm run build:esbuild`, using the probe script `.crew/probe/a.mjs`.

I also tried these variants. Their output matches what CommonMark gives, as far as I checked by eye:
- **Loose outer list:** `- - a`, a blank line, then `foo` gives `<p>foo</p>` with the inner list still tight.
- **Lazy continuation:** `- - a` followed by `foo` and `bar` stays inside the inner item.
- **Paragraph break:** `foo`, a blank line, then `bar` gives a plain `foo` and a `<p>bar</p>`.
- **Nesting and siblings:** an ordered list inside a bullet, a sibling item `- b`, a nested `- b` and a blockquote after the inner list all come out right.
- **Loose sibling:** `- - a`, a blank line, then `- b` makes only `b` loose.
- **Plain list:** `- a` followed by `foo` is unchanged, and the loose `- a`, blank line, `foo` form still gives `<p>` tags.

I didn't run the repo's test suite, only these inputs. I didn't compare against a CommonMark reference implementation. There were no uncommitted source changes, so the fix is already in HEAD.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 80 s.
