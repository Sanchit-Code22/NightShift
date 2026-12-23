# Report: case-026

Run: case-026-20261222183520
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
expected: "<p><a href=\"https://x.test/\"><code>\\]</code></a></p>\n<p><a href=\"https://x.test/\"><code>\\[</code></a></p>\n<p><img src=\"https://img.test/\" alt=\"\\]alt\"></p>\n"
actual:   "<p><a href=\"https://x.test/\"><code>]</code></a></p>\n<p><a href=\"https://x.test/\"><code>[</code></a></p>\n<p><img src=\"https://img.test/\" alt=\"]alt\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 05d546992b; older ones cannot be built).

## Cause
The full check chain now passes with exit code 0: full build, quick build, spec tests, unit tests, UMD test, type tests and ESLint on `src/Tokenizer.ts`.

The earlier failure was in the type tests only. `npm run build:esbuild` doesn't generate `lib/marked.d.ts`, so the tests couldn't find types for `marked`. Running `npm run build` first fixed that, with no further code changes.

**Cause:** `outputLink` in `src/Tokenizer.ts` removed the backslash from `\[` and `\]` across a whole link or image label, including inside code spans, where a backslash is literal.

**Fix:** the label is now tokenized as written (`lexer.inlineTokens(cap[1])`), and the inline rules handle escapes outside code spans. The repro passed with this change.

**Behaviour to be aware of:**
- The token's `text` property is unchanged, so it still drops those backslashes, even inside code spans. I kept it that way for custom renderers and extensions that read it.
- An escaped bracket outside a code span now appears as its own `escape` child token.

I added no regression test, since test files were off limits.

## Fix
Branch crew/case-026-20261222183520, commit 327e58e21bc3a057cd0a856e087a7b400f5e5688.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..c22096cc 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -26,7 +26,9 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   const outerInRawBlock = lexer.state.inRawBlock;
   lexer.state.inLink = true;
   lexer.state.linkEmitted = false;
-  const tokens = lexer.inlineTokens(text);
+  // Tokenize the label as written: the inline rules handle escapes themselves,
+  // and a backslash is literal inside a code span.
+  const tokens = lexer.inlineTokens(cap[1]);
   const textHasLink = lexer.state.linkEmitted;
   lexer.state.linkEmitted = outerLinkEmitted;
   lexer.state.inLink = outerInLink;

```

## Second opinion
Verdict: HOLDS

I could not break the fix. The reported input now gives exactly the expected output.

- **Old against new:** I compared the current build with one using the previous commit's `Tokenizer.ts`, over these escape cases:
  - inline, reference, collapsed and shortcut links and images;
  - code spans, emphasis, raw HTML, autolinks, nested brackets and tables;
  - default, `gfm:false`, `pedantic` and `breaks` options.
- **Results:** 515 outputs changed. 432 now match `commonmark` where they didn't before. The other 83 are tables, which `commonmark` doesn't support, or differ from it under both builds. I reviewed one example of each distinct new output among those and saw no regression. The differences were in how `commonmark` handles tables, `breaks` and HTML inside `alt`.
- **Extra cases:** I ran a smaller set, including a 5,000-escape label and labels that look like reference links, and found no new errors.
- **One unrelated difference:** `www.a.com [www.b.com\]](u)` autolinks the bare `www.a.com`, unlike `commonmark`. That is GFM autolinking, and the old build gives the same output.
- **Tests:** `npm run test:specs` and `npm run test:unit` passed.

I changed no source or test files. I added `diff.mjs` and `more.mjs` under `.crew/probe/`, and `diff.mjs` generates `old.bundle.mjs` there. The build also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 117 s.
