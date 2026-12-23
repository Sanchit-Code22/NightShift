# Report: case-026

Run: case-026-20261223134229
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
**Cause:** `outputLink` in `src/Tokenizer.ts` removed backslashes before `[` and `]` from the link or image label *before* the label was lexed. That also stripped them inside code spans, so `` `\]` `` turned into `` `]` ``. In a code span the backslash is literal.

**Fix:** The label is now lexed from its raw text (`lexer.inlineTokens(cap[1])`). Escapes outside code spans are still handled by the normal inline escape rule. The token's `text` field is unchanged.

`node .crew/repro.mjs` prints PASS and exits 0. The spec tests (2001) and unit tests (243) all pass. I did not run lint, type checks or the other `npm test` steps.

The standalone run `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests all pass with the fix. The earlier repro run (`node .crew/repro.mjs`) also passed. I did not run lint or the type checks.

## Fix
Branch crew/case-026-20261223134229, commit 1dff7a7e3585ba5c89dfadc040a87e5a353eed72.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..608455fd 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -26,7 +26,8 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   const outerInRawBlock = lexer.state.inRawBlock;
   lexer.state.inLink = true;
   lexer.state.linkEmitted = false;
-  const tokens = lexer.inlineTokens(text);
+  // lex the raw label so escapes inside code spans are preserved
+  const tokens = lexer.inlineTokens(cap[1]);
   const textHasLink = lexer.state.linkEmitted;
   lexer.state.linkEmitted = outerLinkEmitted;
   lexer.state.inLink = outerInLink;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now produces the expected output with `{"silent":true}`. I also ran 29 new inputs under three option sets, and each one gave the expected output. The three sets were `{silent:true}`, `{silent:true,gfm:false}` and `{silent:true,pedantic:true}`.

The new inputs, run with all three option sets, were:
- **Code spans:** `` [`a\]` b](u) ``, ``[``a\]``](u)``, `` [`a` `\]`](u) ``, `` [`\\`](u) `` and `` [`\]]`](u) `` all kept the backslash inside `<code>`.
- **Plain escapes:** `[\]](u)`, `[\[](u)` and `[a\]b](u)` still unescape to `]`, `[` and `a]b`.
- **Nesting and emphasis:** `` [[`\]`]](u) `` and `` [*`\]`*](u) `` render correctly.
- **Images:** `` ![\]`x\]`](u) `` gives alt `]x\]`.
- **Reference links:** `` [`\]`][r] ``, `` [`\]`][] `` and `` [`\]`] `` with a matching definition render correctly.
- **Titles:** `` [`\]` ](u 'ti\"tle') `` keeps the escaped quote in the title.
- **Two links in one paragraph:** `` [`a\]`](u) [`b\[`](v) `` renders both.
- **Backticks:** ``[x `a](u)` y](v)`` and `` [`a](u)` `` give the same output as before the change.

`npm run test:specs` exited 0 and `npm run test:unit` reported 2001 pass, 0 fail.

In pedantic mode, `` [`\]`] `` and `` ![`\]`] `` plus a definition stay as plain text. This looks like existing pedantic behaviour for reference links, not something this fix caused, but I didn't compare it against the unfixed code.

The `git diff` against HEAD showed nothing under `src/`, because the fix is already committed (`1dff7a7e crew attempt 1`). I only added `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 70 s.
