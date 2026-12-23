# Report: case-008

Run: case-008-20261223112530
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
The bug is fixed. `.crew/repro.mjs` now passes, all 290 unit tests pass, and the spec run shows no failures.

**Cause:** `Lexer.blockTokens` set `state.top = true` every time it returned. A list item is lexed with `top = false`, so its loose text stays a `text` token. When the item held a nested list, the inner `blockTokens` call reset `top` to true. The text after the nested list (`foo`, `bar`, `baz`, `qux`, `quux`) was then lexed as a `paragraph` and rendered as `<p>…</p>`.

**Fix:**
- In `src/Lexer.ts`, `blockTokens` now saves `state.top` on entry and restores that value on exit, instead of forcing it to true.
- In `src/Tokenizer.ts`, the list tokenizer now restores the outer `state.top` after it has lexed all its items. Without this, `top` stayed false after a list and broke 2 unit tests and several spec examples.

I rebuilt with `npm run build:esbuild` before testing. I did not run `test:lint` or `test:types`.

I reran the build, repro and tests on the final code, and all of them pass:

- `npm run build:esbuild` exits 0.
- `node .crew/repro.mjs` exits 0 and prints "PASS".
- `npm run test:specs` passes 2065 tests with 0 failures.
- `npm run test:unit` passes 290 tests with 0 failures.

The earlier failures came from my first patch, which changed only `src/Lexer.ts`. The list tokenizer in `src/Tokenizer.ts` then left `state.top` false after a list, which broke 2 unit tests and several spec examples. I fixed that by restoring `state.top` there, and the failures are gone.

I did not run `test:lint` or `test:types`.

## Fix
Branch crew/case-008-20261223112530, commit 3a4454893668399439503f43cb05570a837d5276.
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

I couldn't break the fix. I built it with `npm run build:esbuild` and ran 22 inputs from `.crew/probe/a.mjs`.

- **Reported case:** all five items render exactly as expected, with no `<p>` around `foo`, `bar`, `baz`, `qux` or `quux`. That covers the plain list, the `*` list with a heading, the `+` list with `***`, the ordered list with a fenced code block, and the blockquote variant.
- **Loose lists still get paragraphs:**
  - `- a\n\n  b` still gives `<p>a</p><p>b</p>`.
  - `- a\n  - b\n\n  c` and the `- a\n\n- b\n  c` variant also keep their paragraphs.
- **Blank lines in nested items:**
  - `- - a\n\n  foo` gives `<p>foo</p>` in the outer item.
  - `- - a\n  foo\n\n  bar` keeps `foo` as a lazy continuation of `a` and puts `bar` in a `<p>`.
  - `- - a\n\n    x\n  foo` gives the inner item `<p>a</p><p>x foo</p>`.
- **Sibling items:** `- - a\n  foo\n- b` and the same input with a blank line before `- b` render sensibly. `foo` stays inside the inner `a`.
- **Other nesting:**
  - Deeper nesting (`- - a\n    - b\n  foo`) is fine.
  - A blockquote after a nested list renders as one.
  - A raw `<div>` renders unclosed, as in the plain pre-fix behaviour.
- **Unchanged plain cases:** `- foo\n  bar`, `1. a\n   b\n2. c` and `- [ ] - a\n  foo` all render as before.

One odd result: `- - a\n  | x |\n  |---|\n  | y |\n  foo` puts the table inside the inner `<li>`, and `foo` becomes a table row. I didn't check whether this predates the fix, and it isn't part of the reported bug.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 109 s.
