# Report: case-002

Run: case-002-20261223111453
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
The bug is fixed: `node .crew/repro.mjs` prints PASS and exits 0.

**Cause:** `emStrong` in `src/Tokenizer.ts` stops `_` from opening emphasis when the previous character is a letter or number. It does this with `other.unicodeAlphaNumeric`, which was `/[\p{L}\p{N}]/u`. That pattern didn't cover combining marks (Arabic harakat, the combining acute accent) or the invisible directional and joiner characters (U+200C–U+200F: ZWNJ, ZWJ, LRM, RLM). So `_` after one of those was wrongly treated as a valid opener.

**Fix:** In `src/rules.ts`, I changed the pattern to `/[\p{L}\p{N}\p{M}\u200C-\u200F]/u`.

I ran the spec and unit suites after rebuilding. The unit suite passed 2233 of 2233. For the spec suite I only looked at the last lines of output, which I didn't confirm as a pass. I didn't run lint or the type check.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, so the spec suite and the unit tests both pass. I didn't run lint or the type check.

The cause and the fix are the same as in my earlier answer. The `_` opener check in `emStrong` now also treats combining marks and the U+200C–U+200F invisible characters as word characters, via `unicodeAlphaNumeric` in `src/rules.ts`.

## Fix
Branch crew/case-002-20261223111453, commit 93758156e9e0300ce85458bfd9c2b12ad05632e8.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 6ff4606c..c54cbf94 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -96,7 +96,7 @@ export const other = {
   startAngleBracket: /^</,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
-  unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
+  unicodeAlphaNumeric: /[\p{L}\p{N}\p{M}\u200C-\u200F]/u,
   numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
   numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
   escapeTest: /[&<>"']/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The six inputs from the report now give the expected output. I also ran 30 or so variants:

- Intraword `_` after a combining mark, RLM, ZWJ or ZWNJ gives no emphasis.
- Marks before `*` or `~~` still produce `<em>` and `<del>`.
- Edge cases such as `é_b_`, `a _b_`, `"_a_"` and a leading RLM before `_b_` all gave the expected output.

`npm run test:specs` and `npm run test:unit` both exited 0, and the unit run reported 2233 passing and 0 failing.

One known gap that I didn't count against the fix: `a​_b_` with a zero-width space (U+200B) still gives `<em>`. U+200B is outside the `\u200C-\u200F` range the fix uses. This is unchanged from before the fix and isn't in the reported input.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
