# Report: case-002

Run: case-002-20261223095828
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
The repro now passes (`node .crew/repro.mjs` exits 0), and the spec suite and unit tests are green. The unit run shows 2233 pass and 0 fail. The command's overall exit code was 1 and the sandbox logged one refused Launch Services lookup. I didn't investigate that. The spec run's own summary lines were cut off by `tail`, so I'm relying on the unit count and the repro for the fix.

**Cause:** Marked refuses to open a `_` emphasis run directly after an alphanumeric character. That check, `other.unicodeAlphaNumeric` in `src/rules.ts`, only matched `[\p{L}\p{N}]`. Combining marks (Arabic fatha U+064E, combining acute U+0301) and invisible format characters (RLM U+200F, ZWJ U+200D) didn't match. A `_` after one of them was treated as having no word character before it, so `_قطة_` became `<em>`.

**Fix:** I changed the regex to `/[\p{L}\p{N}\p{M}\p{Cf}]/u` so marks and format characters count as part of the word.

I didn't run lint, the type check or `test:recheck`.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0 and was recorded as a confirmed pass. Earlier, `node .crew/repro.mjs` also passed and printed "output is as expected".

I haven't run lint, `test:types` or `test:recheck`.

## Fix
Branch crew/case-002-20261223095828, commit f0ae3057d1dd2c247ae8d0dd75f8e67a4db0c24f.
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

The fix holds. I couldn't break it, and all six cases from the report now give the expected output.

I built with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

- **Reported input:** it matches the expected HTML.
- **Underscore after a mark or invisible format character:** these stay literal. I tried combining marks, RLM, ZWJ, ZWSP, the soft hyphen and U+FE0F. I tried them with `_`, with `__`, and with the underscore after the closing delimiter. `a_b́_` is also literal.
- **Cases that still produce emphasis:**
  - Intraword `*` and `~~` still produce `<em>` and `<del>` after combining marks and ZWJ.
  - `_قطة_` at the start of a line, after a space and inside parentheses still produces `<em>`.
  - `_x́_` still produces `<em>`.
- **Options:** I ran the inputs with `gfm:true,silent:true`, `gfm:false` and `pedantic:true`. All gave sensible output, and pedantic mode keeps its old looser behaviour.
- **Suites:** the specs and unit tests pass (2233 passed, 0 failed).

One change you might notice: an invisible format character such as ZWSP, BOM or the soft hyphen right before an opening `_` now blocks emphasis. For example, `​_x_` renders literal. This follows the CommonMark flanking rules, because those characters are neither whitespace nor punctuation. I treated it as correct, not as a bug.

`git diff` showed no changes against HEAD, so the fix is already committed. The only thing I touched was the files under `.crew/probe/`. The build also rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 71 s.
