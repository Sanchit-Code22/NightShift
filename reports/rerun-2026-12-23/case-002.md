# Report: case-002

Run: case-002-20261222211825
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
Intraword `_` emphasis was being applied after combining marks and invisible format characters. For example, `كَتَبَ_قطة_` got `<em>` because the character before the `_` was a diacritic. The repro now prints PASS and exits 0. The spec tests and all 2233 unit tests pass.

**Cause:** `emStrong` returns early for an `_` opener when the previous character matches `other.unicodeAlphaNumeric` (`/[\p{L}\p{N}]/u`). The characters in your input are not letters or numbers:
- the Arabic diacritic is a combining mark (`\p{M}`);
- U+200F (right-to-left mark) and U+200D (zero-width joiner) are format characters (`\p{Cf}`);
- the combining accent in `x́` is also `\p{M}`.

So the check didn't fire and `_` was treated as a valid opener.

**Fix:** in `src/rules.ts`, I changed the regex to `/[\p{L}\p{N}\p{M}\p{Cf}]/u`. Marks and format characters now count as part of the word, so no emphasis starts after them.

This also means `_` won't open emphasis after any other `\p{Cf}` character, such as a soft hyphen. I didn't run the lint or type checks.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. The spec and unit suites pass with the fix in `src/rules.ts`, and the earlier repro run (`node .crew/repro.mjs`) already printed PASS and exited 0.

## Fix
Branch crew/case-002-20261222211825, commit 4f0cf1f7d36ab1585c32e3375451f781c18d3a02.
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

The fix holds. I couldn't break it.

I built it with `npm run build:esbuild`. Then I ran your six inputs plus about 20 new ones through `.crew/probe/a.mjs`. I compared the output against the build from before the fix (`HEAD~1`).

- **Your inputs:** all six give the expected output. The Arabic with diacritics, RLM, ZWJ and the combining accent keep a literal `_`. `كتب _قطة_` and `(_قطة_)` still give `<em>`.
- **Inputs that used to work:** these are unchanged: `_a_`, `a_b_c`, `foo-_b_`, `«_b_»`, `😀_b_`, `*a*_b_`, `x́*y*` and `a ‏ _b_` (RLM then space). The same goes for `a_b_` with an accented letter, and for the closing side, `_a_‏` and `a_‏b_`.
- **Behaviour that changed:** a mark or format character directly before `_` now blocks emphasis. That covers ZWSP, LRM, soft hyphen, word joiner and BOM, alone or after a letter. Before the fix these gave `<em>`. This follows from the change to `unicodeAlphaNumeric`, and I judged it consistent with the same fix. It is also the same treatment the fix gives your RLM and ZWJ cases.

I only wrote scripts under `.crew/probe/`. The rebuild rewrote the git-ignored `lib/` bundles, and `git status` is clean.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
