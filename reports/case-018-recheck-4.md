# Report: case-018

Run: case-018-20261223091753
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
The repro now exits 0 and matches the expected HTML. The spec suite (2031 tests) and the unit suite (256 tests) both pass. I didn't run lint or type checks.

**Cause:** the Lexer lets an indented-code line continue a paragraph or text token, since indented code can't interrupt one. In a list item, `    after wrapping` was lexed as code and merged into the text token. The code regex also swallows the blank lines that follow the line, so the merge took those with it. The blank line that should have ended the paragraph was lost, and the following `    npm install` was merged in too.

**Fix** (in `src/Lexer.ts`, the `code` branch of `blockTokens`): when the code token is merged into a preceding paragraph or text token, only its first line is merged. The trailing blank lines stay in `src`, so they are lexed as a space token that ends the paragraph. The next indented line then becomes a real code block.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. In the earlier piped run, `.crew/repro.mjs` exited 0 and printed "PASS: output is as expected". I didn't run lint or type checks.

**Cause:** in `src/Lexer.ts`, an indented-code line that continues a paragraph or text token was merged along with the blank lines after it. That dropped the blank line that should have ended the paragraph, so the following `    npm install` was merged in too.

**Fix:** in the `code` branch of `blockTokens`, only the first line is merged into the preceding paragraph or text token. The blank lines stay in the source, so they end the paragraph. The next indented line is then lexed as a code block.

## Fix
Branch crew/case-018-20261223091753, commit b95227fb720597d5e0b1622cba6d91b0c5c28fb4.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..47f5f251 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,22 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+          // Only the first line continues the paragraph; blank lines after it
+          // must stay in src so they still end the paragraph.
+          const firstLineEnd = token.raw.indexOf('\n');
+          if (firstLineEnd !== -1 && firstLineEnd < token.raw.length - 1) {
+            token.raw = token.raw.slice(0, firstLineEnd);
+            token.text = token.text.slice(0, token.text.indexOf('\n'));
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

The fix held against everything I tried. I built with `npm run build:esbuild` and ran 11 inputs through `.crew/probe/a.mjs` with `{silent:true}`.

- **Original input:** the output matches the expected HTML exactly.
- **Ordered lists:** `1. a` with a 7-space-indented continuation, and a 3-space continuation followed by a code block and then `d`, both render a paragraph, then `<pre><code>`, then `<p>d</p>`.
- **Inputs that used to work:** a plain loose list with a 2-space-indented second paragraph still gives two `<p>` elements. A code block after a blank line at 6-space indent, followed by `d`, still renders correctly.
- **Other layouts:** a nested list, a lazy continuation line, a two-paragraph item followed by code, and a list inside a blockquote all gave sensible output.
- **Extra spaces:**
  - A tab-indented continuation and a 5-space-indented continuation keep a few extra leading spaces in the paragraph text (`a\n  b`, `   c`). That is whitespace inside a text node, so the comparison rule may or may not ignore it.
  - I didn't check whether it also happens without the fix, or whether CommonMark strips those spaces.
  - Neither case involves the reported bug.

I changed no files apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 81 s.
