# Report: case-008

Run: case-008-20261223090117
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
Fixed. The repro now passes, and the spec tests (2065) and unit tests (290) all pass.

**Cause:** `Lexer.blockTokens` set `state.top = true` unconditionally when it returned. A list item's children are lexed in a nested `blockTokens` call with `top = false`, which makes trailing text come out as `text` tokens, so the list stays tight. When an item began with a nested list, the nested call's return flipped `top` back to `true`. The item's remaining text (`foo`, `bar`, …) was then parsed as a `paragraph`, which rendered as `<p>…</p>`.

**Fix:**
- `src/Lexer.ts`: `blockTokens` now saves `state.top` on entry and restores that value on exit, instead of forcing `true`.
- `src/Tokenizer.ts`: `list()` saves `state.top` before its item loop and restores it afterwards. Without this the flag stayed `false` after a list, which broke other specs.

I didn't run lint or the type checks.

The fix is in and the checks pass. `npm run build:esbuild && npm run test:specs && npm run test:unit`, run on its own with no pipe, exited 0. Earlier runs showed 2065 spec tests and 290 unit tests passing with none failing, and `node .crew/repro.mjs` printed PASS.

The cause and fix are as in my earlier message. A nested `blockTokens` call reset `state.top` to `true`, which turned item text into `<p>` paragraphs. The fix restores the caller's `top` value in `src/Lexer.ts` and in the list tokenizer in `src/Tokenizer.ts`.

## Fix
Branch crew/case-008-20261223090117, commit 753035ea156426c541efdadc69423ba28396e926.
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
index bd8c0a34..5ee02b00 100644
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
@@ -658,6 +659,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           list.loose = hasMultipleLineBreaks;
         }
       }
+      this.lexer.state.top = outerTop;
 
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected HTML, and none of my new inputs gave a wrong output. I made no changes beyond the probe scripts in `.crew/probe/`.

I rebuilt with `npm run build:esbuild`. `diff_context` showed no worktree changes in `src`, so I tested the build as it stood. I ran about 30 new inputs with `{silent:true}`. Besides the reported input, I covered these:
- **Tight and loose lists:** `- -\n  foo`, `- - a\n\n  foo`, `- - a\n  foo\n\n  bar`, `- -\n\n  foo` (loose, so `<p>foo</p>`), and `- a\n\n  foo`. Tight cases give bare text and loose ones give `<p>`.
- **Following content in the outer item:** an ATX heading, a `---` rule, a blockquote, an HTML block and a fenced code block. All render in the outer item with the right wrapping, and trailing text stays unwrapped in tight lists.
- **Nesting:** the inner list as an ordered list, a sibling `- b` at the outer indent, and a deeper-indented lazy continuation.
- **Multiple items:** `- -\n  foo\n- -\n  bar`, and a following `- b` item after a heading. Both render correctly.
- **Other inputs:** `- - -\n  foo` (a thematic break, then a paragraph) and `-\n  foo`.

One oddity: with a GFM table at indent 2 after `- - a`, the table lands inside the inner item and the trailing line `t` becomes a table row. Strict CommonMark/GFM would probably put the table in the outer item. This differs from the reported case. The plain `- a\n  | table` case behaves normally. I couldn't compare against the pre-fix build without changing files, so I don't know whether the fix caused it, and I'm not counting it as a break.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 95 s.
