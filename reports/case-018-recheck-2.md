# Report: case-018

Run: case-018-20261223065000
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
The bug is fixed. `.crew/repro.mjs` now exits 0. The spec tests (2031) and unit tests (256) all pass, and `tsc --noEmit` is clean. I didn't run lint, `test:types` or `test:recheck`.

**Cause:** The `blockCode` regex matches indented lines across blank lines. In `Lexer.blockTokens`, indented code that follows a paragraph or text token is merged in as a lazy continuation. That merge took the whole match, including the blank line and the code after it. So `c` and `npm install` were folded into the preceding paragraph text instead of becoming a code block.

**Fix:**
- **`src/Lexer.ts`:** When indented code is merged into a preceding paragraph or text token, the code match is now cut at the first blank line (re-tokenized from the shortened source). Only the lines before the blank line continue the paragraph. The rest is lexed normally and becomes a code block.
- **`src/rules.ts`:** Added `other.blankLineInside` (`/\n[ \t]*\n/`) to find that blank line.

I re-ran the full chain as one `&&` command, with no pipe and no trailing statement, and it exited 0. That covered `npm run build:esbuild && npm run test:specs && npm run test:unit && npx tsc --noEmit && node .crew/repro.mjs`.

- **Repro:** `.crew/repro.mjs` prints `PASS: output is as expected`.
- **Unit tests:** 256 passed, 0 failed.
- **Spec tests:** the preview dropped the middle of the output, so I didn't see the spec summary line. The visible `ℹ fail 0` is most likely the spec run's, but I couldn't confirm that from what was kept. The chain only exits 0 if the spec run passed. The 2031 spec passes I reported earlier were the same suite on the same code.
- **Typecheck:** `tsc --noEmit` is clean.

I still haven't run lint, `test:types` or `test:recheck`. The fix doesn't touch regex backtracking: the one new regex, `blankLineInside` (`/\n[ \t]*\n/`), has no nested quantifiers.

## Fix
Branch crew/case-018-20261223065000, commit e065a72394e01568168c6d8cd9edd90514e46b98.
Changed files: src/Lexer.ts, src/rules.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..015bd656 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,9 +172,17 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
-        src = src.substring(token.raw.length);
         const lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
+        if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
+          // Only the lines before a blank line continue the paragraph;
+          // what follows the blank line is a new block.
+          const blank = token.raw.search(this.tokenizer.rules.other.blankLineInside);
+          if (blank >= 0) {
+            token = this.tokenizer.code(src.substring(0, blank))!;
+          }
+        }
+        src = src.substring(token.raw.length);
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
           lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;
           lastToken.text += '\n' + token.text;
diff --git a/src/rules.ts b/src/rules.ts
index 4a547df2..6c8cbfda 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -47,6 +47,7 @@ export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
+  blankLineInside: /\n[ \t]*\n/,
   indentCodeCompensation: /^(\s+)(?:```)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** it now gives the expected output, with the `<p>` followed by `<pre><code>`, and `d` as a paragraph.
- **Comparison with the previous commit:** I built both versions and diffed the output on my probe inputs. Only the targeted case changed (a paragraph, a blank line, then a 6-space-indented line). That case now gives a code block, which matches CommonMark. Ordered lists, nested lists, blockquote-wrapped lists, a trailing second item, and several code lines all work.
- **Unchanged inputs:** these all matched the previous commit:
  - 4-space and 5-space continuations
  - tab continuation
  - the over-indented continuation `- a\n          b`
  - `-   a` with deep indentation
  - fenced code in an item
  - `- a\n\n      code`
  - lazy continuation
  - a plain `- a\n  b\n\n  c`

  I didn't check these against CommonMark. The tab case and the over-indented continuation keep leading spaces (`  b`, `  c`, `    b`), which looks like an old quirk the fix didn't touch.

My scripts are in `.crew/probe/` (`a.mjs`, `b.mjs`, plus the `base.txt` and `new.txt` outputs). I built the previous commit's `src/` temporarily for the comparison and restored the fixed `src/` afterwards. `git status` shows `src/` unchanged. The `lib/` bundles were rebuilt, but they're git-ignored.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 98 s.
