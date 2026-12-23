# Report: case-008

Run: case-008-20261222175350
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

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
I fixed the bug, and the full check chain now passes: build, spec tests, unit tests, type checks and ESLint on `src`. The repro also passed after the fix.

**Cause:** `Lexer.blockTokens` always set `state.top = true` when it finished, even when it was a nested call. A list nested inside an item, such as `- -`, therefore switched paragraphs back on for the rest of that item. The text after it (`foo`, `bar`, `baz`, `qux`, `quux`) was wrapped in `<p>`.

**Fix:**
- `src/Lexer.ts`: `blockTokens` now restores the value `top` had when it was called.
- `src/Tokenizer.ts`: `list()` saves `top` before reading its items and restores it afterwards, so text after a top-level list is still a paragraph.

The earlier failure was in the type check only. The quick `build:esbuild` doesn't generate the type declarations it needs, and after a full `npm run build` it passes. This needed no code change.

I didn't add a spec fixture for this case because you asked me not to change test files.

## Fix
Branch crew/case-008-20261222175350, commit 6dd0553319462bd3dd737a41197844be88146566.
Changed files: src/Lexer.ts, src/Tokenizer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 31fc8bea..95320688 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -132,6 +132,8 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
     // list items and block quotes lex their contents with a nested call, so
     // restore the outer last token when it returns
     const outerLastToken = this.state.lastToken;
+    // a nested call must not turn paragraphs back on in a list item
+    const outerTop = this.state.top;
     if (this.options.pedantic) {
       src = src.replace(other.tabCharGlobal, '    ').replace(other.spaceLine, '');
     }
@@ -326,7 +328,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
     }
 
-    this.state.top = true;
+    this.state.top = outerTop;
     this.state.lastToken = outerLastToken;
     return tokens;
   }
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bd8c0a34..d77e5f3e 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -645,6 +645,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       // First pass: tokenize items and finalize list.loose from spacers before placing checkboxes
       // Where each item's inline queue entries start, so the checkbox is removed from its own text
       const queueStarts: number[] = [];
+      const top = this.lexer.state.top;
       for (const item of list.items) {
         this.lexer.state.top = false;
         queueStarts.push(this.lexer.inlineQueue.length);
@@ -658,6 +659,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           list.loose = hasMultipleLineBreaks;
         }
       }
+      this.lexer.state.top = top;
 
       // Second pass: place task checkboxes using the final list.loose
       for (let i = 0; i < list.items.length; i++) {

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but I broke it on a neighbouring one: an HTML tag alone on a line, after the text that follows a nested list, now splits off from that text.

**Input that used to work and is now wrong** (`{"silent":true}`):

```
- -
  foo
  <a>

- z
```

- **Before the fix, and in the `commonmark` reference:** `<p>foo\n<a></p>`
- **After the fix:** `<p>foo</p>\n<a>`

The same happens when the nested list is followed by `# h` or `***`, then `bar` and `<a>`. With `<span class="x">` in place of `<a>`, the span ends up outside the paragraph.

**Related, in a tight list:** `"- -\n  hello\n  <span class=\"x\">\n  world\n  </span>\n"` now gives `hello<span class="x">`, with the line break gone, so the words render joined as "helloworld". The old output was also wrong here (it added a `<p>`), but it kept the break.

**Likely cause:** the HTML tokenizer in `src/Tokenizer.ts` only stops such a tag from interrupting when the previous token is a `paragraph`. The fix correctly makes these lines `text` tokens, which that check misses. The same fault already happens without a nested list (`- foo\n  <a>`), before and after the fix, so the fix exposes it on more inputs. Checking for `text` as well may solve it, but I haven't tried that.

**What held up**
- The reproduction script passes on the original input, and the spec tests (2065) and unit tests (290) pass.
- I compared the old and new builds on 8,976 generated input and option combinations, and 1,130 outputs differed. In 659 of those the new output matched the reference. The only case I found where the old output matched in GFM or non-GFM mode and the new one didn't is the HTML-tag one above. Pedantic and `breaks` mismatches weren't checked individually.
- **Extension behaviour change:** a block extension that calls `blockTokens` twice inside a list item used to get a `<p>` from the second call. Now neither call does, which is consistent but visible to extension users.

I changed only files under `.crew/prob

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 152 s.
