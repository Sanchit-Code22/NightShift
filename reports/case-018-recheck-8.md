# Report: case-018

Run: case-018-20261223163648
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
The repro now passes, and the spec tests (2031) and unit tests (256) pass. `npm run lint` printed no errors. I didn't run `npm run test:types` or the full `npm test`.

**Cause:** the indented-code regex (`blockCode`) matches across blank lines, so it grabbed `    after wrapping\n\n    npm install` as one code token. An indented code block can't interrupt a paragraph, so the Lexer merged that whole token into the preceding text token. That merge pulled in the code after the blank line.

**Fix:** in `src/Lexer.ts`, when the code token has to continue a paragraph, only its first line is merged. The Lexer consumes just that line, and the rest, after the blank line, is lexed again. It then becomes a real code block. Code that isn't continuing a paragraph is unchanged.

The bug is fixed. I re-ran the whole chain as one command: `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint && node .crew/repro.mjs`. It exited 0, with the build, spec tests, unit tests, lint and `.crew/repro.mjs` all passing. I didn't run `npm run test:types` or the full `npm test`.

## Fix
Branch crew/case-018-20261223163648, commit b2bd5db4bdf7d703259a4ee129dab8ebe4b552b9.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..cb9bc9fb 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,22 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+          // Only the first line continues the paragraph; a blank line ends it,
+          // so code after the blank line is lexed again.
+          const newlineIndex = token.raw.indexOf('\n');
+          if (newlineIndex !== -1 && newlineIndex < token.raw.length - 1) {
+            const line = token.raw.slice(0, newlineIndex);
+            token = { ...token, raw: line, text: line.replace(other.codeRemoveIndent, '') };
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

I couldn't break the fix. The reported input now produces the expected HTML, and the other inputs I tried gave correct output.

The spec suite passed (2031 tests, 0 failures). `npm run test:unit` exited 0, but I filtered its output away, so I didn't see its counts.

I ran these inputs through `new Marked({silent:true}).parse` in `.crew/probe/p.mjs`:
- **Original input:** matches the expected output exactly.
- **Single item with an indented code block:** the code block is split out correctly, with and without a trailing paragraph `d`.
- **Nested list:** the indented code lands inside the inner item.
- **Ordered list:** it gives the same structure as the bullet case.
- **Tight list with continuation lines:** it stays tight, with no extra paragraphs.
- **Lazy continuation followed by code:** correct.
- **Four-space continuation:** it stays a paragraph, not code. This matches CommonMark, since it is only two spaces past the list content offset.
- **Tab-indented code:** correct; the code keeps its two leading spaces.
- **Fenced block, blockquote and ordinary paragraph inside list items:** all unchanged and correct.

`git diff` on `src` showed no changes, so the fix is probably already committed. I judged correctness by reading the HTML against CommonMark rules.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 112 s.
