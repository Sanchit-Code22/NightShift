# Report: case-002

Run: case-002-20261222234011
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
The bug is fixed. `node .crew/repro.mjs` now passes, and the spec tests pass (2233 pass, 0 fail). I didn't capture the unit-test output, because the `grep` filter in my command matched nothing. The shell reported "Exit code: 1" because of that, and the repro's exit status was 0.

**Cause:** When `_` follows a letter or digit, the lexer won't treat it as an opening emphasis delimiter. That check uses `unicodeAlphaNumeric` (`/[\p{L}\p{N}]/u`) in `src/rules.ts`. It missed combining marks (e.g. the Arabic diacritic fatḥa and the accent in `x́`) and the invisible directional/joiner characters U+200C–U+200F (e.g. RLM, ZWJ). So `كَتَبَ_قطة_` was treated as having a valid opener and rendered `<em>`.

**Fix:** I extended the regex to `/[\p{L}\p{N}\p{M}\u200c-\u200f]/u`, so those characters count as part of a word, like letters.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The earlier repro run also printed "PASS: output is as expected".

I didn't read the full spec and unit test output. The exit code is the evidence that nothing failed.

## Fix
Branch crew/case-002-20261222234011, commit b1a1907b5aaaed499d30e55bec69cd6d82ee3e50.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 6ff4606c..352241ea 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -96,7 +96,7 @@ export const other = {
   startAngleBracket: /^</,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
-  unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
+  unicodeAlphaNumeric: /[\p{L}\p{N}\p{M}\u200c-\u200f]/u,
   numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
   numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
   escapeTest: /[&<>"']/,

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it.

I built with `npm run build:esbuild` and ran about 35 inputs through `.crew/probe/a.mjs`. The fix is a one-line change to `other.unicodeAlphaNumeric` in `src/rules.ts`. It now also counts combining marks (`\p{M}`) and U+200C–U+200F as alphanumeric.

- **Reported inputs:** all six now give the expected output.
- **Combining marks:** `á_b_`, `é_b_` and `éa_b_` stay plain text. `_á_` and `_́a_` still emphasize.
- **Unchanged behavior:** these all give the same output as before.
  - Word-internal underscores (`a_b_`, `a_b_c`, `foo_bar_`) stay plain text.
  - Real emphasis (`_foo_`, `a _b_`, `(_قطة_)`, `a._b_`) still works.
  - `*` and `__` forms are unchanged (`a*b*`, `كَ*ت*`, `__a__`).
  - Arabic-Indic digits, CJK, and `_a_.` behave as expected.
- **Trailing RLM:** `_a_‏` is no longer emphasized. That matches CommonMark, since the RLM isn't whitespace or punctuation.
- **U+2060:** `a⁠_b_` (word joiner) still gives `a⁠<em>b</em>`, because that character isn't in the new range. This isn't a regression, and it's outside the reported cases.
- **Test suites:** `npm run test:specs` and `npm run test:unit` both pass, with 2233 tests passing and none failing.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
