# Report: case-002

Run: case-002-20261223160610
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
The repro passes now (`node .crew/repro.mjs` exits 0), and the spec suite shows 2233 tests, 0 failing. I didn't run the other checks in `npm test`, such as lint and types.

**Cause:** `emStrong` has a rule that an `_` can't open emphasis in the middle of a word. That rule tests the previous character with `unicodeAlphaNumeric`, which was `/[\p{L}\p{N}]/u`. Combining marks (`\p{M}`, e.g. the Arabic fatha and the combining acute) and invisible format characters (`\p{Cf}`, e.g. the right-to-left mark and the zero-width joiner) don't match it. So `_` after one of them was treated as if it followed punctuation or a space, and it opened emphasis.

**Fix:** In `src/rules.ts` I changed the pattern to `/[\p{L}\p{N}\p{M}\p{Cf}]/u`.

I didn't read the unit test results beyond the totals above, so I haven't confirmed which suite those 2233 tests came from.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the build, the spec tests, the unit tests and the repro. I didn't run lint or the type check.

**Cause:** the "no `_` emphasis inside a word" check in `emStrong` didn't count combining marks or invisible format characters as word characters. That is why `_` after them still opened emphasis.

**Fix:** in `src/rules.ts`, `unicodeAlphaNumeric` is now `/[\p{L}\p{N}\p{M}\p{Cf}]/u`.

## Fix
Branch crew/case-002-20261223160610, commit 5736da32e5db2d37231e7bb7cab78498f8b2de97.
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

I'm done probing, and the fix held on every input I tried.

I built with `npm run build:esbuild` and ran 36 inputs through `new Marked({gfm:true,silent:true})` in `.crew/probe/a.mjs`. The fix is a one-line change in `src/rules.ts`: `unicodeAlphaNumeric` now also matches `\p{M}` and `\p{Cf}`.

- **Reported input:** all six cases give the expected output. The first four stay literal and the last two are still emphasised.
- **Similar inputs:** marks (U+0301) and format characters (U+200D, U+200C, U+200F, U+200B, U+00AD) before `_` stay literal, including with trailing text like `a‍_b_c` and `x́_y_z`. `__` is also still blocked after a combining mark.
- **Inputs that used to work:** `*` is unaffected (`á*b*` still gives `<em>`). `x́ _y_`, `_á_`, `_foo_bar_baz_` and `日本_語_` behave as before, and `_foo_bar_baz_` still wraps the whole span.
- **Edge cases:** `‍_a_` (U+200D at the start) and `́_a_` (U+0301 at the start) are now literal, where the old build would have emphasised them. I'm treating that as acceptable and not a break, because `_` is not allowed to open emphasis after a non-space, non-punctuation character.
- **Test suites:** `npm run test:specs` and `npm run test:unit` both exit 0. The unit run shows 2233 pass and 0 fail.

I did not edit any file apart from my probe script, and the `lib/` build output was rebuilt as a side effect of the build.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 77 s.
