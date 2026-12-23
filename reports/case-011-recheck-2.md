# Report: case-011

Run: case-011-20261223063226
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
The bug is fixed, but the combined check still exits non-zero because `test:lint` fails on a file I didn't touch.

- **Lint failure:** the only error is `.crew/repro.mjs` line 27, `Unexpected space before function parentheses` (`@stylistic/space-before-function-paren`). It also appears with my change stashed, so it was there before my edit. The file is the harness-provided repro and I'm told not to change test files, so I left it.
- **Fix:** it is in `src/Tokenizer.ts`, in the list-continuation branch of `blockquote`. It stops the "a list can't interrupt a paragraph" check from rejecting the list that is already open, which was what caused the `reading 'raw'` crash. It also restores `lexer.state.top` afterwards, so the trailing `c` renders as tight-list text instead of `<p>c</p>`.
- **Checks:** `npm run build:esbuild` passes. `node .crew/repro.mjs` passes. The spec tests (2059) and unit tests (288) pass. `npx eslint src` is clean.
- **To get a fully green lint run:** someone needs to fix the space before the function parentheses on line 27 of `.crew/repro.mjs` (or exclude `.crew` from lint). I'd leave that to whoever owns the harness.

## Fix
Branch crew/case-011-20261223063226, commit e9724586dcedd5d41bab069cd61c139054a1e883.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..1d6d1eaf 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // the list already exists, so the paragraph-interrupt check must not apply
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The full input from the report now gives exactly the expected HTML, and `npm run test:specs` and `npm run test:unit` both pass (2059 tests, 0 failures).

I also ran 24 new inputs, each under `{silent:true}`, `{silent:true, gfm:false}` and `{silent:true, pedantic:true}`. None threw the `reading 'raw'` error, and the default-option output looked right on the cases I read. I only read the default-options output, not the `gfm:false` or `pedantic` output, which I only checked for the error.

- **Ordered-list variants:** a start of `1`, `12` or `2)`, an ordered list under `1.`, `-` or `*` items, and a task item (`[x]`).
- **Multi-item and nested lists:** `2. b` followed by `3. c`, and a nested `- b` / `  - c` list inside the blockquote.
- **Lazy continuation and interruptions:** an indented `    c` continuation line, a blank line before `c`, and a following `- c` item.
- **Blocks after the list inside the quote:** `---`, `# h`, a code fence and a nested `>` quote.
- **Controls:** the same list in a plain top-level `>` blockquote.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 107 s.
