# Report: case-002

Run: case-002-20261223143411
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
expected: "<p>كَتَبَ_قطة_</p>\n<p>a‏_b_</p>\n<p>a‍_b_</p>\n<p>x́_y_</p>\n<p>كتب <em>قطة</em></p>\n<p>(<em>قطة</em>)</p>\n"
actual:   "<p>كَتَبَ<em>قطة</em></p>\n<p>a‏<em>b</em></p>\n<p>a‍<em>b</em></p>\n<p>x́<em>y</em></p>\n<p>كتب <em>قطة</em></p>\n<p>(<em>قطة</em>)</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 9d7f8647ef; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0. The spec suite passes with 2233 tests and no failures. I didn't see the unit-test result: the summary lines I filtered for didn't print.

**Cause:** `Tokenizer.emStrong` refuses to open an `_` emphasis when the previous character is alphanumeric, so `a_b_` isn't treated as emphasis. It tests that with `unicodeAlphaNumeric`, which was `/[\p{L}\p{N}]/u`. That pattern leaves out combining marks (Arabic diacritics, the combining accent in `x́`) and invisible format characters (the right-to-left mark and the zero-width joiner). `_` therefore wrongly opened emphasis after them.

**Fix:** In `src/rules.ts`, I changed `unicodeAlphaNumeric` to `/[\p{L}\p{N}\p{M}\p{Cf}]/u`. `\p{M}` is the Unicode "mark" category and `\p{Cf}` is "format character".

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0 (confirmed pass). The earlier run already showed `.crew/repro.mjs` printing PASS.

## Fix
Branch crew/case-002-20261223143411, commit bae0d470467b7a92bee0d878abfba5cfe1172145.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 6ff4606c..16829144 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -96,7 +96,7 @@ export const other = {
   startAngleBracket: /^</,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
-  unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
+  unicodeAlphaNumeric: /[\p{L}\p{N}\p{M}\p{Cf}]/u,
   numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
   numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
   escapeTest: /[&<>"']/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 40 inputs through `.crew/probe/a.mjs`.

- **Reported input:** all six paragraphs now match the expected HTML.
- **Underscore after a mark or format character:** `_` after an Arabic diacritic, a combining acute, RLM (U+200F), ZWJ (U+200D), ZWNJ, LRM, ZWSP, a variation selector or a combining enclosing keycap no longer opens emphasis. These stay literal.
- **Cases that still work:** `_foo_`, `a _b_`, `(_قطة_)`, `كتب _قطة_`, and a mark followed by a space and then `_b_` all give `<em>`.
- **Other markers and spots:** `*y*` after a mark still emphasizes. `__b__` after a mark stays literal, as it does after a plain letter. A trailing combining mark after the closing `_` stays literal. `**a**_b_` still gives strong plus em.

`git diff` showed no changes under `src/` against HEAD. The fix may already be committed, or the tree may already include it. I tested the built output either way.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
