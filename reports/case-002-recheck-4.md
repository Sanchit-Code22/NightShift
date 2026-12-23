# Report: case-002

Run: case-002-20261223084910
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
The bug is fixed: `node .crew/repro.mjs` now passes, the spec suite shows 2233 passing and 0 failing, and the unit tests show 408 passing and 0 failing.

**Cause:** `emStrong` in `src/Tokenizer.ts` stops an `_` from opening emphasis when the character before it is a letter or number. It tests that with `other.unicodeAlphaNumeric`, which was only `[\p{L}\p{N}]`. Combining marks like the Arabic diacritic in `كَتَبَ` and the accent in `x́` didn't count, so `_` after them was treated as a valid opener. The same happened after the invisible RLM and ZWJ characters (U+200F, U+200D).

**Fix:** In `src/rules.ts`, I widened `unicodeAlphaNumeric` to `/[\p{L}\p{N}\p{M}\u200d\u200f]/u`. Intraword `_` after these characters no longer opens emphasis. Cases like `كتب _قطة_` and `(_قطة_)` still produce `<em>`.

## Fix
Branch crew/case-002-20261223084910, commit 7157af93ebab1e55d63df4c032f0ccaa59c8f050.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 6ff4606c..3731ae1b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -96,7 +96,7 @@ export const other = {
   startAngleBracket: /^</,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
-  unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
+  unicodeAlphaNumeric: /[\p{L}\p{N}\p{M}\u200d\u200f]/u,
   numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
   numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
   escapeTest: /[&<>"']/,

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it with 37 new inputs.

The fix is a one-line change to `unicodeAlphaNumeric` in `src/rules.ts`. It now also counts combining marks (`\p{M}`), ZWJ (`\u200d`) and RLM (`\u200f`) as word characters. I rebuilt with `npm run build:esbuild` and ran the probes from `.crew/probe/a.mjs`.

- **The six reported inputs:** all six now give exactly the expected output.
- **Intraword underscores:** these stay literal: `a_b_`, `a_b_c`, `foo_bar_`, `foo__bar__`, `1_a_`, `é_a_`, `日本_語_`, and `a‏__b__` with a RLM before the underscores.
- **Other combining marks:** a decomposed accent before `__` (`á__b__`) stays literal. So do an enclosing mark and a spacing mark before `_` (`a⃝_b_`, `aः_b_`).
- **Unchanged behaviour:** `*` emphasis is untouched, e.g. `a‍*b*` and `á*b*` still give `<em>`. A ZWNJ or zero-width space before `_` (`a‌_b_`, `a​_b_`) still gives `<em>`.
- **Normal emphasis:** `_a_`, `_á_ b`, `_a‏_ b` and `كتب _قطة_` still give `<em>`.
- **Closing side:** a mark or RLM right after a closing `_` (`_a_́`, `_a_‏`, `_a_‍ b`) stays literal, and `*a*́` still emphasizes.

One thing I'd call debatable rather than wrong: a leading lone RLM or combining mark before `_a_` (`‏_a_`, `́_a_`) stays literal. This is consistent with how the fix treats these characters as word characters.

I changed nothing apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
