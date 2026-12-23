# Report: case-018

Run: case-018-20261222181756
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
I fixed the bug: your example now produces the expected output.

**Cause:** inside a list item, a paragraph's first line is read on its own, so the indented lines after it are first matched as indented code. The indented code rule spans blank lines. Since indented code can't interrupt a paragraph, the lexer appended the whole match to the paragraph, including everything past the blank line. That swallowed `npm install` and `c`.

**Fix:**
- In `src/Lexer.ts`, when an indented code match follows a paragraph or text token, only the lines before the first blank line are now added to the paragraph. The rest is tokenized again, so it becomes a code block and the list is treated as loose.
- I added the blank-line pattern (`doubleNewline`) to `src/rules.ts`.

**Checks:**
- After `npm run build:esbuild`, `node .crew/repro.mjs` passes.
- All spec tests (2031) and unit tests (256) pass.
- ESLint on `src` and `tsc --noEmit` are clean.

I didn't run the rest of `npm test` (docs build, UMD, CJS and `attw` checks). I didn't add a spec test or change any test files.

## Fix
Branch crew/case-018-20261222181756, commit e395bb3f9dba0672f710bce36396edb272db7ef2.
Changed files: src/Lexer.ts, src/rules.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..2b4893da 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,14 +172,20 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
-          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
-          lastToken.text += '\n' + token.text;
+          // A blank line ends the paragraph, so only the lines before it continue
+          // it. The rest is left in src to be tokenized again.
+          const end = token.raw.search(other.doubleNewline);
+          const raw = end === -1 ? token.raw : token.raw.substring(0, end);
+          const text = end === -1 ? token.text : raw.replace(other.codeRemoveIndent, '');
+          src = src.substring(raw.length);
+          lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + raw;
+          lastToken.text += '\n' + text;
           this.inlineQueue.at(-1)!.src = lastToken.text;
         } else {
+          src = src.substring(token.raw.length);
           tokens.push(token);
         }
         continue;
diff --git a/src/rules.ts b/src/rules.ts
index 4a547df2..f4205f5b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -59,6 +59,7 @@ export const other = {
   leadingSpaceTab: /^[ \t]+/,
   multipleSpaceGlobal: /\s+/g,
   blankLine: /^[ \t]*$/,
+  doubleNewline: /\n[ \t]*\n/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   // Neutralize a lazy setext underline, including one with trailing tabs.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. All 2031 spec tests and 256 unit tests pass, and the reported case now gives the expected output.

- **Fuzzing:** I ran 300,000 generated inputs with default options against both the pre-fix build and `commonmark`. The fix changed the output of 320 distinct-or-repeated runs.
  - There were no exceptions and no case where the old output matched `commonmark` and the new one doesn't.
  - Ignoring leading and trailing whitespace on text lines, 315 of the changed runs now match `commonmark`.
  - The other 5 are also closer to it. Their remaining differences are in parts the old output got the same way, such as a `<p>` around text after a nested list.
- **Hand-written cases:** I tried blank lines containing spaces or tabs, CRLF, ordered, nested and task lists, blockquotes, and reference links. I also ran them with `gfm: false`, `breaks` and `pedantic`. The blank-line cases now split into a paragraph and a code block as expected.

Two differences from `commonmark` remain, and neither comes from the fix:

- `"- a\n\tb\n\n\tc\n"` keeps two leading spaces on `b` and `c`. Its output is the same as before the fix.
- Trailing spaces before the blank line, as in `b  `, stay inside the `<p>`.

My scripts and the pre-fix build they use are under `.crew/probe/`. The build step also regenerated the git-ignored files in `lib/`, and `git status` shows no changes.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 126 s.
