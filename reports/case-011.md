# Report: case-011

Run: case-011-20261222180104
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
I fixed the crash in `src/Tokenizer.ts`, and `node .crew/repro.mjs` now passes.

**Cause:** when a blockquote contains a list and is followed by a line without `>` (a lazy line), `blockquote()` calls `list()` again to take in that line. Inside a list item, the lexer still thought the previous token was the item's text (`a`). A list can't interrupt text unless it is non-empty and starts with a bullet or `1`. So for `2.`, `0.` or an empty item, `list()` returned `undefined`, and reading `.raw` from it crashed.

**Fix:** around that second `list()` call:
- The previous token is now the one before the original list inside the blockquote, so the list is accepted again.
- `state.top` is saved and restored. Lexing the list items changed it, which wrapped the trailing `c` in an unwanted `<p>` once the crash was gone.

**Checks:**

| Check | Result |
|---|---|
| Spec tests | 2059 of 2059 pass |
| Unit tests | 288 of 288 pass |
| Type check | passes after a full `npm run build` (the fast build doesn't generate the type files it needs) |
| Lint on `src/Tokenizer.ts` | passes |
| `npm run test:lint` (whole project) | fails on one style error in `.crew/repro.mjs`, which I left alone |

I didn't add a new spec test, since you asked me not to change test files. `src/Tokenizer.ts` is the only change shown by `git status`.

## Fix
Branch crew/case-011-20261222180104, commit 93baf75d37f2a1f35ae9a0c3bd1b1563ce6c7635.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..9a91d37c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,15 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // The old list already started here, so judge it against the token before
+          // it, not the outer one (e.g. a list item's text, which it cannot interrupt)
+          const outerLastToken = this.lexer.state.lastToken;
+          const outerTop = this.lexer.state.top;
+          this.lexer.state.lastToken = tokens.at(-2);
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          // lexing the items leaves `top` changed
+          this.lexer.state.top = outerTop;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I could not break the fix. Your example input now gives the expected output under the comparison rule, and the spec tests (2059) and unit tests (288) pass.

**Fuzzing:** I ran 85,260 generated variations of list, blockquote and nested-list inputs, comparing the build before the fix with the fixed one, using commonmark 0.31.2 as reference.
- **Crashes:** there were none, either with the default options or with `gfm:false`, `breaks:true` or `pedantic:true`.
- **Regressions:** no input that used to match CommonMark stopped matching it.
- **Changed outputs:** 346 inputs that didn't crash before now give different output, and 144 of them now match CommonMark. The other 202 all have a heading or code fence inside the quoted list item (`- # h` or `- ```).

**One leftover difference, not a regression:** `"> - a\n>   > - # h\n  c"` keeps `c` inside the list item, while CommonMark puts it in a paragraph after the outer blockquote. The old output was also wrong here (`<p>c</p>` inside the item). I only sampled the 202, so I can't say they all differ from CommonMark for this same reason.

**Other checks:** `- [ ] a\n  > 2. b\nc` used to crash and now renders a task checkbox, which differs from CommonMark only because tasks are a GFM feature. Timing with up to 2,000 continuation lines was about the same as the old build on a comparable bullet list.

I added only scripts under `.crew/probe/`. `npm run build:esbuild` also rebuilt the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 125 s.
