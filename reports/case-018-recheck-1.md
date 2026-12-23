# Report: case-018

Run: case-018-20261222230009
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
expected: "<ul>\n<li><p>Run this\nafter wrapping</p>\n<pre><code>npm install\n</code></pre>\n</li>\n<li><p>a\nb</p>\n<pre><code>c\n</code></pre>\n<p>d</p>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><p>Run this\nafter wrapping\n\nnpm install\n</p>\n</li>\n<li><p>a\nb\n\nc</p>\n<p>d</p>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is bced6159d3; older ones cannot be built).

## Cause
The repro now passes. `tsc --noEmit` reports no errors, and the spec tests (2031) and unit tests (256) all pass. `npm run lint` printed no errors, and it runs `eslint --fix`.

**Cause:** the indented-code rule matches `    b\n\n    c` as one block, blank line included. In `Lexer.blockTokens`, any indented code that followed a paragraph or text token was appended to it, so the blank line and the code that should have followed it ended up in the paragraph.

**Fix:**
- **`src/Lexer.ts`:** indented code only continues a paragraph or text token when that token doesn't already end in a blank line. Only the lines before the first blank line are merged, and the trailing newline is stripped from the merged text. The rest is lexed as a real code block.
- **`src/rules.ts`:** I added a `blankLineInside` regex, `/\n[ \t]*\n/`, which the lexer uses to find that first blank line.

I didn't run `test:recheck` or the other `npm test` steps (UMD, CJS, types).

The bug is fixed. I ran the full chain as one command (`npm run build:esbuild && npx tsc --noEmit && npm run test:specs && npm run test:unit && npm run lint && node .crew/repro.mjs`), and it exited 0.

- **Spec tests:** the preview shows `ℹ fail 0`, but the spec output was truncated, so I didn't see the pass count here. The 2031 passes come from my earlier run.
- **Unit tests:** 256 pass, 0 fail.
- **Repro:** `.crew/repro.mjs` prints `PASS: output is as expected`.
- **Types and lint:** `tsc --noEmit` and `npm run lint` finished with no errors.

## Fix
Branch crew/case-018-20261222230009, commit 05a0757e87f8ead982f88fd9e99f69add1ca23e4.
Changed files: src/Lexer.ts, src/rules.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..0d677953 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -171,13 +171,23 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       }
 
       // code
-      if (token = this.tokenizer.code(src)) {
+      const prevToken = tokens.at(-1);
+      const continuesParagraph = (prevToken?.type === 'paragraph' || prevToken?.type === 'text') && !prevToken.raw.endsWith('\n\n');
+      let codeSrc = src;
+      if (continuesParagraph) {
+        // Only the lines before a blank line can continue the paragraph
+        const blankIndex = src.search(other.blankLineInside);
+        if (blankIndex >= 0) {
+          codeSrc = src.slice(0, blankIndex + 1);
+        }
+      }
+      if (token = this.tokenizer.code(codeSrc)) {
         src = src.substring(token.raw.length);
-        const lastToken = tokens.at(-1);
+        const lastToken = tokens.at(-1) as Tokens.Paragraph | Tokens.Text;
         // An indented code block cannot interrupt a paragraph.
-        if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+        if (continuesParagraph) {
           lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
-          lastToken.text += '\n' + token.text;
+          lastToken.text += '\n' + (token.text.endsWith('\n') ? token.text.slice(0, -1) : token.text);
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
           tokens.push(token);
diff --git a/src/rules.ts b/src/rules.ts
index 4a547df2..c268c65d 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -59,6 +59,7 @@ export const other = {
   leadingSpaceTab: /^[ \t]+/,
   multipleSpaceGlobal: /\s+/g,
   blankLine: /^[ \t]*$/,
+  blankLineInside: /\n[ \t]*\n/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   // Neutralize a lazy setext underline, including one with trailing tabs.

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but a similar input still renders wrongly. Its "loose list" detection misses a paragraph followed by an indented code block.

CommonMark says a blank line between two block children of one item makes the list loose, so the paragraph should be wrapped in `<p>`. The reported input only comes out right because its second item has a blank line before `d`, which already makes the list loose.

Inputs that give wrong output (run with `new Marked().parse`, probes in `.crew/probe/`):
1. `- a\n      b\n\n      c\n` gives `<li>a\nb<pre><code>c\n</code></pre></li>`. Expected `<li><p>a\nb</p><pre><code>c\n</code></pre></li>`.
2. `- a\n- b\n      c\n\n      d\n` gives a tight list, `<li>b\nc<pre>…`. Expected `<p>b\nc</p>` before the `<pre>`.
3. `1. a\n       b\n\n       c\n` gives `<li>a\nb<pre>…`. Expected `<p>a\nb</p>`.
4. `> - a\n>       b\n>\n>       c\n` gives the same tight output. Expected `<p>a\nb</p>`.
5. `- a\n  - b\n        c\n\n        d\n` gives `<li>b\nc<pre>…` inside the nested list. Expected `<p>b\nc</p>`.

Other inputs I tried gave plausible output:
- `- a\n  b\n\n  c\n` gives a loose list with two paragraphs.
- `- a\n\n      c\n` gives `<p>a</p>` followed by the code block.
- `- a\n  b\n\n      c\n` gives `<p>a\nb</p>` followed by the code block.
- The tab and five-space variants give two paragraphs, as expected.
- The fenced-code and `-\n      code` inputs look fine.

I did not confirm whether the tight-list output in inputs 1–5 also occurred before the fix.

VERDICT: BROKEN — inputs: `- a\n      b\n\n      c\n`; `- a\n- b\n      c\n\n      d\n`; `1. a\n       b\n\n       c\n`; `> - a\n>       b\n>\n>       c\n`; `- a\n  - b\n        c\n\n        d\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 102 s.
