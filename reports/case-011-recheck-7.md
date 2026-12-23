# Report: case-011

Run: case-011-20261223145036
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
The repro now passes (`node .crew/repro.mjs` exits 0), and the spec tests (2059) and unit tests (288) pass. I did not run lint or type checks.

**Cause:** the crash was in `blockquote()` in `src/Tokenizer.ts`. When a lazy continuation line follows a nested list inside a blockquote, it re-parses the list with `this.list(newText)!`. Inside a list item, `list()` returns `undefined` for a list that doesn't start with a bullet or `1` (such as `2. b`), because it treats it as interrupting an outer text paragraph. The `!` hid that, so the next line read `.raw` of `undefined`. The list is actually the start of the blockquote's content, so that check shouldn't apply.

The same re-parse had a second bug. `list()` lexes its items, which leaves `state.top` set to `true`. A trailing `c` after the blockquote then became a `<p>` instead of plain item text.

**Fix:** around that `this.list(newText)` call, the code now clears `state.lastToken` and saves and restores `state.top`.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` ran as one chain and exited 0. That covers the build, the spec tests, the unit tests and the repro script. I didn't run lint or type checks.

## Fix
Branch crew/case-011-20261223145036, commit 9ad2a977d27ef7bccce834eea2b28a56bad087b7.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..e4ceaf52 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // the list starts the blockquote content, so it is not interrupting an outer paragraph
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          // list item lexing leaves state.top set to true, so restore it
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Given input:** it matches the expected output, with no "An error occurred" result.
- **New inputs:** I ran 23 variants through a probe script and none threw or produced the error. They included:
  - nested blockquotes, and `2)` delimiters;
  - lazy continuation lines, blank-line separation, and following `---` or `#` lines;
  - a multi-item `2. b` / `3. c` list inside the blockquote, and a bare `-` marker;
  - an ordered-list parent (`1. a`), a nested list, and a fenced code block;
  - top-level (non-list) blockquotes.

  All outputs I read looked correct.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` pass (2059 tests, 0 failures).

My shell output dropped some of the middle variants. I checked the dropped part with a second command and confirmed no error markers in any case.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 94 s.
