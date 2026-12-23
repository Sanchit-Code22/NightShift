# Report: case-008

Run: case-008-20261222224530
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
The bug is fixed. `node .crew/repro.mjs` passes, and `npm run test:specs` and `npm run test:unit` show no failures. I didn't run lint, the type check, or the full `npm test`.

**Cause:** `Lexer.blockTokens` set `state.top = true` every time it returned. The list tokenizer sets `top = false` before lexing each item, so the text inside the item isn't wrapped in `<p>`. A nested list (`- -`, `* - a`) is lexed by its own `blockTokens` call, and that call put `top` back to `true`. Any text after the nested list in the same item, like `foo`, was then treated as a top-level paragraph and wrapped in `<p>`.

**Fix:**
- In `src/Lexer.ts`, `blockTokens` now saves the `top` value it was called with and restores that value on return, instead of forcing `true`.
- In `src/Tokenizer.ts`, the list tokenizer now saves `top` before its item loop and restores it afterwards. Without this, `top` stayed `false` after a list and broke later spec tests.

The fix is in and checked. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own with no pipe and exited 0. `node .crew/repro.mjs` also passed after the fix.

I didn't run lint, `test:types` or the full `npm test`.

The "Entity and numeric character references 15 of 17" line in the spec summary is a known-failing case in the spec data, not a test failure. It showed up in the earlier output too.

## Fix
Branch crew/case-008-20261222224530, commit 555cd07e6e0db921ec927e42be39d1ce060a9bd1.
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

I couldn't break the fix. The reported input now matches the expected HTML exactly, and every variant I tried behaved sensibly.

I rebuilt with `npm run build:esbuild` and ran probe scripts `.crew/probe/a.mjs`, `b.mjs` and `c.mjs` with `{silent:true}`. I haven't compared any of these outputs against the CommonMark reference parser. I checked them by reading.

- **Reported input:** the five cases (`- -`, `* - a` with a heading, `+ - a` with a rule, `1. - a` with a fenced code block, and the blockquote) give tight output: `foo`, `bar`, `baz`, `qux` and `quux` appear with no `<p>` tags.
- **Blank line after the nested list** (`- - a\n\n  foo`, and `- -\n\n  foo`): `foo` is still wrapped in `<p>`, which is correct for a loose item.
- **Lazy continuation:** `- - a\n  foo` gives `a\nfoo` inside the inner item. A trailing `- c` at the same indent becomes a sibling of the inner item.
- **Neighbouring lists:** `- - a\n  foo\n- - b\n  bar` and `- -\n  foo\n- bar` each render their items separately and tight.
- **Loose lists:**
  - `- a\n\n  b` and `- a\n  foo\n\n- b` still give `<p>` tags.
  - `- a\n  - b\n\n  foo` gives a loose item.
  - `- - a\n\n- b` makes the outer list loose, but the inner list stays tight.
- **Other nested content:** a blockquote and an HTML block after the nested list render correctly. `1. - a\n   foo\n\n   bar` gives a tight `foo` and a `<p>bar</p>`. The case with no trailing newline works too.
- **Task-list marker:** `- [ ] - a\n  foo` renders as plain text, as it did before.

One oddity: a GFM table directly after a nested item's paragraph (`- - a\n  | a | b |…\n  z`) puts the table inside the `<li>` after `a`. The `z` line is absorbed as a table row. The same thing happens without nesting (`- a\n  | a | b |…`), so it isn't a regression from this fix.

`diff_context` reported no changes under `src` against HEAD, so I couldn't view the fix as a diff.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 96 s.
