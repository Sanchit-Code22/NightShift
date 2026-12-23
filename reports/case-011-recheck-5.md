# Report: case-011

Run: case-011-20261223101624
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
The bug is fixed: `node .crew/repro.mjs` now passes. The spec tests (2059) and unit tests (288) pass, and `eslint src` printed nothing.

**Cause:** Both problems were in `Tokenizer.blockquote`, in the branch that feeds a lazy continuation line back into a list inside the quote.
- **The crash:** `this.list(newText)` returned `undefined`. `list()` refuses to start a list when the lexer's `state.lastToken` is a `text` token, to avoid a list interrupting a paragraph. Inside the outer `- a` item that token was the outer item's `a`, so the rule fired even though the list was already open. The code then read `.raw` on `undefined`.
- **A second error behind it:** `list()` leaves `state.top` set to `true` after it tokenizes its items. That made the trailing `c` render as `<p>c</p>` instead of plain text.

**Fix (`src/Tokenizer.ts`):** Around that `this.list(newText)` call, I set `state.lastToken` to the token before the list (`tokens.at(-2)`) and restore it afterwards. I also restore `state.top` to its saved value after the call.

I did not run the full `npm test`.

The bug is fixed. This time I ran the whole chain as one command: `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src && node .crew/repro.mjs`. It exited 0, so the build, spec tests, unit tests, eslint and the repro all passed.

I didn't run the full `npm test`.

The cause and the two-part fix in `src/Tokenizer.ts` are as in my earlier answer.

## Fix
Branch crew/case-011-20261223101624, commit 67556f09422064d3627e025a9bcde6420f9951ad.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..24b335a2 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // re-tokenizing an existing list, so the outer lastToken must not decide paragraph interruption
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = tokens.at(-2);
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          // tokenizing list items leaves top set
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it.

- **Reported input:** the output matches the expected HTML, with no error.
- **No crashes:** I ran about 20 new inputs under three option sets: `{silent:true}`, `gfm:false` and `pedantic:true`. None threw "Cannot read properties of undefined", and the `ERR` grep count was 0. The inputs covered:
  - ordered lists inside blockquotes inside lists, including `2)` delimiters, `12.`, `1.` and a numbered outer list
  - triple-nested blockquotes
  - multiple items in the inner list
  - a following `---` or heading
  - an empty `2.` or `-` item
  - fenced code and indented code inside the inner item
  - a lazy continuation line after a blank line
- **Output spot-check:** I checked the outputs for these inputs, apart from the few lines that were truncated in the tool output, and they looked plausible and consistent with CommonMark. I did not compare them to a reference parser.

I only added scripts under `.crew/probe/`. `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 93 s.
