# Report: case-011

Run: case-011-20261223162016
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
expected: "<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"0\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li></li>\n</ol>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc\nd</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n"
actual:   "<p>An error occurred:</p><pre>Cannot read properties of undefined (reading &#39;raw&#39;)\nPlease report this to https://github.com/markedjs/marked.</pre>"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 3993763cf5; older ones cannot be built).

## Cause
The bug is fixed. `node .crew/repro.mjs` now passes, and the spec tests (2059), unit tests (288) and lint all pass.

**Cause:** When a lazy continuation line follows a list inside a blockquote, `Tokenizer.blockquote` rebuilds the list by calling `this.list(newText)`. Two things went wrong there:
- `list()` refuses to start a list while `lexer.state.lastToken` is a `text` token. Here that token was the outer list item's `a`. So `list()` returned `undefined`, and the following `newToken.raw` threw `Cannot read properties of undefined (reading 'raw')`.
- Once that was fixed, `list()` ended by running `blockTokens`, which sets `state.top = true`. That leaked out, so the trailing `c` became `<p>c</p>` instead of bare text.

**Fix:** In the list branch of `blockquote` in `src/Tokenizer.ts`, I clear `state.lastToken` while calling `list()` and restore both `lastToken` and `top` afterwards. I also added a fallback to `oldToken` in case `list()` still returns `undefined`.

The fix is verified. I ran the build, spec tests, unit tests, lint and `node .crew/repro.mjs` as one chained command, and it exited 0, so every step passed. The only file changed is `src/Tokenizer.ts`.

## Fix
Branch crew/case-011-20261223162016, commit cdf1916660cbf7da03cde4cbaeb0598d4df3dceb.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..c7a4752b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,14 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
-          const newToken = this.list(newText)!;
+          // The list is re-lexed inside the blockquote, so the outer lastToken
+          // (e.g. the text of the enclosing list item) must not block it.
+          const outerLastToken = this.lexer.state.lastToken;
+          const outerTop = this.lexer.state.top;
+          this.lexer.state.lastToken = undefined;
+          const newToken = this.list(newText) ?? oldToken;
+          this.lexer.state.lastToken = outerLastToken;
+          this.lexer.state.top = outerTop;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 24 new inputs (probe script `.crew/probe/a.mjs`) in all four combinations of `gfm` and `pedantic`, with `silent: true`. None threw or produced the "An error occurred" output.

The new inputs were variants of the reported cases:
- start numbers 0, 1 and 2, with `)` delimiters;
- ordered and bullet list items inside a blockquote inside a list item;
- an ordered outer list;
- empty items, task items, and multi-item lists inside the quote;
- lazy continuation lines, and a blank line followed by `c`;
- an `---` or `# h` line inside the quote;
- a nested `>` and an extra indented `>`;
- a sibling list item after the quote.

I read the GFM-mode output for every case and it matches CommonMark. For example, `- a\n  > 2. b\n  > ---\nc` ends the lazy continuation after the `<hr>`, and `c` becomes a separate `<p>` after the list. The six reported inputs produce the expected HTML, except that I didn't run them joined with `---` as in your input. I ran each one on its own.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 92 s.
