# Report: case-008

Run: case-008-20261223161611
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
The bug is fixed. `.crew/repro.mjs` passes, and `npm run test:specs` and `npm run test:unit` show no failures.

**Cause:** `Lexer.blockTokens` always set `state.top = true` when it returned. A list item's contents are lexed with `top = false`, so inline text stays plain text instead of becoming a paragraph. When an item started with a nested list, that nested call reset `top` to `true` on return. The text after it (`foo`, `bar`, `baz`, `qux`, `quux`) was then lexed as a paragraph, which produced `<p>`.

**Fix:**
- In `src/Lexer.ts`, `blockTokens` now saves `state.top` on entry and restores that value on exit, instead of forcing `true`.
- In `src/Tokenizer.ts`, `list()` now saves `state.top` before lexing its items and restores it afterwards. Without this, `top` stayed `false` after a list and broke the spec tests that follow lists.

My attempt to stash the change and compare against the original code failed, so I didn't get a before-and-after test comparison.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, and the repro (`node .crew/repro.mjs`) printed `PASS` earlier, after the same final edit.

The CommonMark summary shows "Entity and numeric character references" at 15 of 17. The spec runner still exits 0. That is a known-skipped group, and those two examples are marked "should fail" in the spec output.

The change is in two places, `src/Lexer.ts` and `src/Tokenizer.ts`, as described in my earlier answer.

## Fix
Branch crew/case-008-20261223161611, commit ab9bb59933306dbcfc9aed6c8de8928c91f120b9.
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

I couldn't break the fix. The original input now gives exactly the expected output. `git diff` on `src` showed no uncommitted changes, so the fix must already be committed. I built with `npm run build:esbuild` and tested with `.crew/probe/a.mjs`.

I also tried these new inputs, and each output was sensible:
- **Loose item:** with a blank line before `foo` or `bar`, the paragraphs are still wrapped in `<p>`.
- **Mixed siblings:** `- -\nfoo` followed by `- x` is tight. When a blank line separates them, both items get `<p>`.
- **Multi-line text:** `foo\nbar` after an empty nested item stays tight.
- **Plain items:** `- a\n  b` still renders as before.
- **Nested list followed by text:** `- a\n  - b\n  c` is unchanged, both tight and with a blank line before `d`.
- **Other blocks after an empty nested item:** a blockquote and a table both render correctly.
- **Thematic break:** `- - -` renders as `<hr>`, which is correct.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 80 s.
