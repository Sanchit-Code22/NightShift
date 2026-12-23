# Report: case-026

Run: case-026-20261223081624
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
The bug is fixed: `node .crew/repro.mjs` now prints PASS. All 2001 spec tests and 243 unit tests pass.

**Cause:** `outputLink` in `src/Tokenizer.ts` removed backslashes before `[` and `]` from the link or image text (`cap[1].replace(outputLinkReplace, '$1')`) before the text was tokenized inline. That also stripped them inside code spans, where they are literal. So `` `\]` `` came out as `` `]` ``.

**Fix:** I removed that pre-replace, so the text is passed to the inline lexer unchanged. Outside code spans, the lexer's existing escape rule still turns `\]` and `\[` into `]` and `[`.

**Side effect:** the link token's `text` field now keeps the raw backslashes (`\]` instead of `]`). I didn't see any test depend on this.

I did not run the full `npm test` (lint, types, UMD/CJS checks).

## Fix
Branch crew/case-026-20261223081624, commit cf1af4fce11f2ed562d590dc8a037ffee30f8a2f.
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

I couldn't break the fix. It is a one-line change in `outputLink` in `src/Tokenizer.ts`: the link text no longer has backslash escapes stripped before it is lexed, so code spans keep their `\]`.

After rebuilding, the three reported inputs give exactly the expected output. I ran about 45 more inputs with `{"silent":true}`, and the pedantic and `gfm:false` options on 19 of them. They covered:
- escaped brackets and escapes in code spans (`` `\]` ``, `` `\[` ``, `` `\\` ``, `` `\` ``, `` `\|` ``)
- double-backtick spans, images, reference links and titles
- plain escapes in link text (`\*`, `\_`, `\~`, `\<`, `\&amp;`, `\\`, `\a`, `\[`, `\]`)
- mixed text and code, nested brackets and inline HTML

All came out CommonMark-correct. `test:specs` and `test:unit` passed (2001 tests, 0 failures).

One oddity: `` [`\]](/u) `` and `` [`a\]](/u) `` don't become links. The link regex is unchanged by the fix, so I believe this was already the case, but I didn't build the old code to confirm.

My scripts are `a.mjs`, `b.mjs` and `c.mjs` in `.crew/probe/`. The build also rewrote the git-ignored `lib/` files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 70 s.
