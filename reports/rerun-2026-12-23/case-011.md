# Report: case-011

Run: case-011-20261222213413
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
The repro now passes (exit 0), and the existing spec and unit tests still pass: 2059 spec and 288 unit, none failing. I didn't run lint or the type check.

**Cause:** The bug is in the list-continuation branch of `blockquote()` in `src/Tokenizer.ts`. That branch re-tokenizes a list that sits inside a blockquote after a lazy continuation line, and it did so with the outer parser state. It went wrong in two ways:
- `state.lastToken` was still the outer list item's `text` token (`a`). The list tokenizer therefore treated the re-parsed `2. b` as interrupting a paragraph, which isn't allowed for a list that doesn't start at 1. It returned `undefined`, and the `!` assertion led to the `reading 'raw'` crash.
- `list()` calls `blockTokens()`, which leaves `state.top` set to `true`. The enclosing tight list item then produced `<p>c</p>` instead of plain text for the line after the blockquote.

**Fix:** In that branch, I now:
- set `state.lastToken` to the token before the list for the re-tokenize, and restore it afterwards;
- restore `state.top` after the call;
- fall back to the old token if `list()` ever returns `undefined`, instead of crashing.

I made no changes to test files.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command. It exited 0, so the build and both test suites pass with the fix in place.

The fix is in `src/Tokenizer.ts`, in the list-continuation branch of `blockquote()`. The crash came from re-parsing a list inside a blockquote with the outer `lastToken`. That made the list tokenizer reject `2. b` and return `undefined`. Separately, `state.top` was left wrong afterwards, which turned `c` into `<p>c</p>`. The branch now sets and restores `lastToken`, restores `top`, and falls back to the old token if `list()` returns nothing.

The earlier run of `node .crew/repro.mjs` printed "PASS: output is as expected" and exited 0. I didn't run the repro again in this last combined command. Lint and the type check weren't run.

## Fix
Branch crew/case-011-20261222213413, commit 77b9363357be4d123b7908a5f9d611fca1fbd0fb.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..51e29cef 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,14 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
-          const newToken = this.list(newText)!;
+          // The list was already accepted inside this blockquote, so re-tokenize it
+          // relative to the preceding blockquote token, not the outer lastToken.
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = tokens.at(-2);
+          const newToken = this.list(newText) ?? oldToken;
+          this.lexer.state.lastToken = outerLastToken;
+          // list item lexing leaves state.top changed; restore the blockquote's frame
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it with `npm run build:esbuild` and ran about 23 new inputs in each of three option sets: `{silent:true}`, `+pedantic` and `+gfm:false`. None of the runs produced "An error occurred", and I only skimmed the HTML for the first ten or so inputs.

- **Reported input:** the cases I read, `2. b`, `2.` and `-` inside a blockquote inside a list item, give the expected output.
- **New inputs:**
  - Triple nesting: `> > > 2. b`.
  - Multiple items: `2. b` followed by `3. c`.
  - Different marker: `2)` in place of `2.`.
  - Blank line: a blank line before the lazy `c`.
  - Nested list: a list nested inside the quoted list item.
  - Empty heading: `> #`.
  - Other shapes: `1.` as the parent list, a quoted parent list, and a fenced code block inside the quoted item.
- **Output I checked:** these are the ones I read, and all look right. That covers `2. b` with lazy `c`, `2. b > c` then `d`, `2.` and `-` with lazy `c`, `2. b` with `3. c`, `2)`, the blank-line case, and triple nesting.
- **Output I didn't read:** a grep for errors was clean for the rest, but I didn't review their HTML.

No files outside `.crew/probe/` were changed by me. The build rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
