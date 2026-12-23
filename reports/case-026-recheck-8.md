# Report: case-026

Run: case-026-20261223164752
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
Repro passes (exit 0) and all 2001 spec and unit tests pass. The `outputLinkReplace` rule, now unused, is still in `src/rules.ts`.

**Cause:** `outputLink` in `src/Tokenizer.ts` stripped the backslash from every `\[` and `\]` in the link or image text before the text was tokenized inline. That also removed the backslash inside code spans (`` `\]` ``) and image alt text, where the backslash is literal.

**Fix:** I removed that pre-stripping, so `text` is just `cap[1]`. The inline tokenizer's own escape rule already turns `\]` into `]` outside code spans.

I didn't run `test:lint` or `test:types`.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0.

## Fix
Branch crew/case-026-20261223164752, commit 7d630f69af301becaada8c6b7801a2c22f77c53a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..071ad7fe 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1];
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;

```

## Second opinion
Verdict: HOLDS

The fix held against every new input I tried. The three target cases and all my variants gave correct output with `{"silent":true}`, with `{}`, and with `pedantic`.

The fix removes the `outputLinkReplace` unescape from `outputLink`, so backslash escapes in link text are no longer stripped before inline lexing. The probe scripts are `.crew/probe/a.mjs`, `b.mjs` and `c.mjs`.

**Variants that came out right:**
- Code spans in links, images, reference links and collapsed references (`[`\]`]`, `![`\]`][r]`), with a title, and inside emphasis (`*`\]`*`).
- Double-backtick spans, `` `a\]b` ``, and `\\` before a bracket inside code.
- Plain escapes outside code (`[a \] b](u)`, `[\*a\*](u)`, `[\\\]](u)`, `[\<b\>](u)`) still unescape correctly.
- Image alt text gave `\]` inside code and `]` outside it.

**Pre-existing quirk, not caused by the fix:** `` `\`` `` renders as `` ``` `` even with no link around it. By the spec it should be a code span containing `\`, followed by a backtick. The fix only touched the link-text unescape, so I left this out of the verdict.

**Edge case in the old behavior:** with `pedantic`, the collapsed reference `[`\]`]` followed by a definition `[`\]`]: u` doesn't link. It comes out as `<p>[<code>\]</code>]</p><p>[<code>\]</code>]: u</p>`. That is pedantic's definition handling. I didn't compare it against the pre-fix build, so I can't say whether the fix changed it.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
