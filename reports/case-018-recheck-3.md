# Report: case-018

Run: case-018-20261223080505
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
The repro now passes, along with the spec suite (2031) and unit tests (256). I ran eslint on `src/Lexer.ts` and it reported nothing.

**Cause:** Inside list items, the indented-code branch in `src/Lexer.ts` merged the whole matched code block into the preceding paragraph or text token. It did this because an indented code block can't interrupt a paragraph. The code tokenizer's match spans blank lines. In `a\n    b\n\n    c`, it matched `    b\n\n    c` as one block. Everything after the first line, including the real code block after the blank line, was therefore absorbed into the paragraph.

**Fix:** When the code match continues a paragraph or text token, only its first line is merged. The rest stays in the source and is lexed again, so a blank line followed by indented code becomes a separate `<pre><code>` block. The change is in `src/Lexer.ts`.

The bug is fixed, and the full chain exited 0 when I ran it on its own. It covered the build, `.crew/repro.mjs`, the spec tests, the unit tests and eslint on `src/Lexer.ts`. The repro printed "PASS: output is as expected".

**Cause:** Inside a list item, the indented-code branch in `src/Lexer.ts` merged a whole matched code block into the preceding paragraph or text token. The code tokenizer's match spans blank lines, so `    b\n\n    c` was treated as one block. The real code block after the blank line was swallowed along with the continuation line.

**Fix:** When an indented-code match continues a paragraph or text token, only its first line is merged. The rest stays in the source and is lexed again. A blank line followed by indented code now becomes its own `<pre><code>` block.

## Fix
Branch crew/case-018-20261223080505, commit 3ca77f73760938baa3be579ce0faec2daca5d0b6.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..a891771c 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,21 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+          // Only the first line continues the paragraph; the rest of the matched
+          // block (after a blank line) is lexed again and may be real code.
+          const newlineIndex = token.raw.indexOf('\n');
+          if (newlineIndex !== -1 && newlineIndex < token.raw.length - 1) {
+            token = this.tokenizer.code(src.substring(0, newlineIndex)) as Tokens.Generic;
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

- **Reported input:** it now produces the expected output. I checked this with and without `gfm`.
- **Nearby inputs:** these all rendered correctly:
  - plain and lazy-continuation lists
  - a list item followed by a blank line and an indented code block
  - a code block followed by a `d` paragraph
  - an ordered-list version of the bug input
  - a nested list
  - fenced code inside an item
  - a blockquote inside an item
  - a tab-indented line after a blank line, which renders as a paragraph (not a code block), as CommonMark requires for that indent
  - a paragraph continuation indented by 4, 5 or 6 spaces
- **Existing tests:** the spec suite passes, and so do all 2031 unit tests (0 failures).
- **Not checked:** the continuation lines indented by 4 or 5 spaces keep some leading whitespace (`a\n  b`). I didn't compare that against the pre-fix build. The comparison rule ignores whitespace, so it shouldn't matter.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 131 s.
