# Report: case-018

Run: case-018-20261222214605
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
`npm run test:lint` still fails, but not because of my change. It fails the same way with my change stashed.

The one error is in `.crew/repro.mjs` at 27:8, `@stylistic/space-before-function-paren`. That file is the task's own repro script, and I was told not to change test files. I left it alone.

My change to `src/Lexer.ts` adds no lint errors, and my last run still shows the following:
- The repro exits 0.
- `npm run test:specs` and `npm run test:unit` pass (2031 tests, 0 failures).
- `tsc --noEmit` is clean.

I stashed and restored my change for the lint comparison. `git status` afterwards shows only `src/Lexer.ts` modified, so the working tree is as before.

## Fix
Branch crew/case-018-20261222214605, commit ea6072db62964857b391bf77ece1a587c8f4b94e.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index 07c55eff..33b3edec 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -172,8 +172,17 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
 
       // code
       if (token = this.tokenizer.code(src)) {
+        let lastToken = tokens.at(-1);
+        if ((lastToken?.type === 'paragraph' || lastToken?.type === 'text') && !this.options.pedantic) {
+          // Only the lines before a blank line continue the paragraph;
+          // what follows the blank line is a new block, possibly code.
+          const blank = /\n[ \t]*\n/.exec(token.raw);
+          if (blank) {
+            token = { ...token, raw: token.raw.slice(0, blank.index), text: token.raw.slice(0, blank.index).replace(this.tokenizer.rules.other.codeRemoveIndent, '') } as Tokens.Code;
+          }
+        }
         src = src.substring(token.raw.length);
-        const lastToken = tokens.at(-1);
+        lastToken = tokens.at(-1);
         // An indented code block cannot interrupt a paragraph.
         if (lastToken?.type === 'paragraph' || lastToken?.type === 'text') {
           lastToken.raw += (lastToken.raw.endsWith('\n') ? '' : '\n') + token.raw;

```

## Second opinion
Verdict: HOLDS

The fix held. None of the new inputs gave a wrong result. I ran about 24 inputs from `.crew/probe/a.mjs` and `.crew/probe/b.mjs` with `{silent:true}`, and some also with `pedantic`. The fix is the `src/Lexer.ts` change in commit `ea6072db`.

- **Original input:** it now gives the expected output exactly.
- **Related list items:**
  - Items with an indented code block after a blank line come out as paragraph plus `<pre><code>`. This includes ordered lists, nested lists, several code lines separated by blank lines, a following `- d` item and a blockquote container.
  - A paragraph, a code block and then a paragraph "d" come out in the right order.
  - Plain `- a\n  b\n\n  c` and lazy continuation still give two paragraphs.
  - Blank lines containing spaces or a tab still split the paragraph from the code.
- **Top level:**
  - `a\n    b\n\n    c` gives a paragraph then code, as in CommonMark.
  - `a\n\n    c` still gives code, as before.
  - Multiple blank lines inside the code are preserved.
- **Pedantic:** the lexer change is skipped when `pedantic` is set, so those outputs are unchanged.

Two outputs look odd but are probably unchanged. Neither is a wrong tag or wrong text.
- **Leading spaces kept:** `<p>a\n    b</p>` and `<p>a\n  b</p>` keep the leading spaces on continuation lines. Your HTML comparison most likely ignores these.
- **Tab continuation:** `- a\n\tb\n\n\tc` gives paragraph `c` with two leading spaces, not code. That matches CommonMark.

I did not run the repo's spec or unit test suites, and I did not compare against the pre-fix build.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 99 s.
