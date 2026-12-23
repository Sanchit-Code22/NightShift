# Report: case-008

Run: case-008-20261223101143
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
The bug is fixed: `.crew/repro.mjs` now prints PASS and exits 0, and the full spec suite and unit suite pass (spec run shows no failures, unit run 290 pass, 0 fail). I didn't run lint or the type checks.

**Cause:** `Lexer.blockTokens` set `state.top = true` when it finished. A list item sets `top = false` so its contents lex as `text` instead of `paragraph`. Lexing the nested list inside the item ran its own `blockTokens`, which set `top` back to `true` on exit. The item's remaining lines (`foo`, `bar`, `baz`, `qux`, `quux`) were then lexed as paragraphs, so they came out wrapped in `<p>`.

**Fix:**
- `src/Lexer.ts`: `blockTokens` now saves `state.top` on entry and restores that value on exit, instead of forcing `true`.
- `src/Tokenizer.ts`: the list tokenizer now saves `state.top` before its item loop and restores it after. Without this, the list left `top` as `false` for whatever followed it, which broke 8 spec tests (the first run showed List items examples 255, 260, 276 and 280 among the failures).

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` run on its own exits 0, and `node .crew/repro.mjs` prints PASS and exits 0. I didn't run lint or the type checks.

**Cause:** `blockTokens` in `src/Lexer.ts` forced `state.top = true` when it finished. A list item sets `top = false` so its contents lex as plain text instead of paragraphs. Lexing a nested list inside the item reset `top` to `true`. The item's following lines (`foo`, `bar`, `baz`, `qux`, `quux`) were then wrapped in `<p>`.

## Fix
Branch crew/case-008-20261223101143, commit a15ed75f02acfedcb8930e8fadc095e6ce1d8d21.
Changed files: src/Lexer.ts, src/Tokenizer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 31fc8bea..e5616c87 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -132,6 +132,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
     // list items and block quotes lex their contents with a nested call, so
     // restore the outer last token when it returns
     const outerLastToken = this.state.lastToken;
+    const outerTop = this.state.top;
     if (this.options.pedantic) {
       src = src.replace(other.tabCharGlobal, '    ').replace(other.spaceLine, '');
     }
@@ -326,7 +327,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
     }
 
-    this.state.top = true;
+    this.state.top = outerTop;
     this.state.lastToken = outerLastToken;
     return tokens;
   }
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bd8c0a34..1ad28254 100644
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
@@ -659,6 +660,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         }
       }
 
+      this.lexer.state.top = outerTop;
+
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {
         const item = list.items[i];

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** The output matches the expected HTML. The text after the nested list is no longer wrapped in `<p>`, in all five cases (`foo`, `bar`, `baz`, `qux`, `quux`). The five cases cover plain text, a heading, a horizontal rule, a fenced code block and a blockquote.
- **New inputs:** I tried 15 variants and found nothing wrong. They covered:
  - loose cases with a blank line before the following paragraph
  - lazy continuation lines
  - a following sibling item, tight and loose
  - a following block quote, bullet list or ordered list
  - three-deep nesting
  - a task-list checkbox before the nested list
  - text indented four spaces

  Each output matched what I expect from CommonMark. For example, `- - a\n\n  foo` keeps `foo` in a `<p>`, and a sibling item after a blank line still gets a `<p>`.
- **One oddity:** `- - a\n  | x |\n  |---|\n  bar` renders the table right after `a` with no break, and `bar` becomes a table row. I did not run it against the unfixed code. A table interrupting a paragraph inside a nested list may behave that way regardless of this fix.

There were no changes under `src/` in the working tree, so the fix is presumably already committed. I rebuilt with `npm run build:esbuild`. The probe scripts are in `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 98 s.
