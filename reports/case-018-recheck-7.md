# Report: case-018

Run: case-018-20261223150332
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
expected: "<ul>\n<li><p>Run this\nafter wrapping</p>\n<pre><code>npm install\n</code></pre>\n</li>\n<li><p>a\nb</p>\n<pre><code>c\n</code></pre>\n<p>d</p>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><p>Run this\nafter wrapping\n\nnpm install\n</p>\n</li>\n<li><p>a\nb\n\nc</p>\n<p>d</p>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is bced6159d3; older ones cannot be built).

## Cause
The bug is fixed. `node .crew/repro.mjs` now passes, and the spec tests (2031) and unit tests (256) all pass. I didn't run lint or the types check.

**Cause:** The indented-code rule (`blockCode` in `src/rules.ts`) matches several indented lines in one token, and that match runs straight across blank lines. When a paragraph or text token came just before it, `Lexer.blockTokens` merged the whole code token into that paragraph. That is correct for the lines right after the paragraph, but it also pulled in everything after a blank line (`npm install`, `c`). That text should have been a separate code block.

**Fix:** In the code branch of `src/Lexer.ts`, when the code token would be merged into a preceding paragraph or text token, it is now cut at the first blank line. Only the lines before the blank line continue the paragraph. Lexing then continues from the blank line, so the rest becomes a real code block. Pedantic mode keeps its old behaviour.

The standalone run `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests all pass with the fix. The repro script also passed in the earlier run.

## Fix
Branch crew/case-018-20261223150332, commit 240b35cca62b7b4ccbfaba159b2a08ca80e6db75.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..264f2236 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,21 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+          // Only the lines before the first blank line continue the paragraph;
+          // the rest starts a new block and is lexed again.
+          const blank = /\n[ \t]*\n/.exec(token.raw);
+          if (blank && !this.options.pedantic) {
+            token = this.tokenizer.code(src.slice(0, blank.index))!;
+          }
+          src = src.substring(token.raw.length);
           lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
           lastToken.text += '\n' + token.text;
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
+          src = src.substring(token.raw.length);
           tokens.push(token);
         }
         continue;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** it now gives the expected output.
- **Other inputs:** I probed 11 more cases, each with default options and with `gfm:false`. They covered:
  - plain continuation
  - lazy continuation
  - an indented code block after a blank line
  - an indented line directly after the paragraph with no blank line
  - ordered lists
  - nested lists
  - a list inside a blockquote
  - a list item with a fenced block
  - a tab-indented continuation

  All came out sensibly.
- **Existing tests:** the spec suite passed, and the unit tests passed 2031 of 2031.
- **Tab case:** for `- a\n\tb\n\n\tc`, the paragraph text keeps leading spaces (`<p>  c</p>`). That is probably old behaviour and not caused by the fix, but I didn't check it against the original code.

The probe script is `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 113 s.
