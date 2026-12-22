# Report: case-002

Run: case-002-20261222174145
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
I fixed the bug: your example input now converts to the expected output, but the full lint step still fails on a file I didn't change.

**Cause:** `emStrong` in `src/Tokenizer.ts` only counted letters and numbers as part of a word before `_`. Vowel marks, combining accents, the right-to-left mark and the zero-width joiner were missed, so `_` after them started emphasis.

**Fix:** as in CommonMark, anything that isn't whitespace or punctuation (including symbols) now counts as part of a word. In `src/rules.ts`, `unicodeAlphaNumeric` is replaced by `notPunctuationOrSpace`, and `src/Tokenizer.ts` uses the new name. A custom tokenizer that reads `rules.other.unicodeAlphaNumeric` would need updating.

**Checks:**
- **Passing:** the build, `node .crew/repro.mjs`, the spec tests (2233), the unit tests (408), `tsc`, and ESLint on both changed files.
- **Failing:** `npm run test:lint` reports one error, a space before function parentheses at line 27 of `.crew/repro.mjs`. That is the repro harness supplied with the task, so I left it alone. It also warns about an unused directive in `src/Tokens.ts`, another file I didn't change.

## Fix
Branch crew/case-002-20261222174145, commit 1cec1b67ecac34da58d43c41a7ffc2ba95b0ad95.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 09acece2..a61a4345 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1249,8 +1249,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       ? runPrevPunct
       : prevChar === '*' || prevChar === '_' || this.rules.inline.punctuation.test(prevChar);
 
-    // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
-    if (match[4] && this.rules.other.unicodeAlphaNumeric.test(prevChar)) return;
+    // _ can't open intraword. CommonMark counts anything but whitespace and
+    // punctuation as part of a word, including combining marks and format characters.
+    if (match[4] && this.rules.other.notPunctuationOrSpace.test(prevChar)) return;
 
     const nextChar = match[1] || match[3] || '';
 
diff --git a/src/rules.ts b/src/rules.ts
index 6ff4606c..fa3bd02e 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -96,7 +96,7 @@ export const other = {
   startAngleBracket: /^</,
   endAngleBracket: />$/,
   pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/,
-  unicodeAlphaNumeric: /[\p{L}\p{N}]/u,
+  notPunctuationOrSpace: /[^\s\p{P}\p{S}]/u,
   numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,
   numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,
   escapeTest: /[&<>"']/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. No input I tried gives wrong output.

- **Reported case:** `.crew/repro.mjs` passes after `npm run build:esbuild`.
- **Comparison with the old code and `commonmark`** (`.crew/probe/diff.mjs`): I ran 6,030 `_` and `*` inputs with `gfm: false`. The prefixes included combining marks, invisible format characters, emoji, characters outside the BMP, links, code and escapes. 673 outputs changed from the previous commit, and all of them now match `commonmark`. There were no regressions.
- **Other options:** with GFM, pedantic and `breaks`, the same set of prefixes changed behaviour for `_b_`. I didn't compare these against a reference parser.
- **Existing tests:** the spec and unit tests pass.

Some behaviour changes are intended but could surprise users:
- `❤️_b_`, `#️⃣_b_`, and `_b_` directly after a zero-width space, soft hyphen or private-use character now stay literal. `__b__` behaves the same way. With `gfm: false`, this matches `commonmark`.
- `rules.other.unicodeAlphaNumeric` was renamed to `notPunctuationOrSpace`. Nothing in `src`, `docs` or `test` still uses the old name. A third-party tokenizer override that reads it would now get `undefined` and fail.
- The commit adds no regression test under `test/specs/new/`.

I changed no source or test files. My scripts and a temporary build of the old version are under `.crew/probe/`, and the build step rewrote the ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 114 s.
