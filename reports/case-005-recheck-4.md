# Report: case-005

Run: case-005-20261223085228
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
f=\"/distinct\">case12a b</a></p>\n<hr>\n<p>*<a href=\"/ascii\">foo*</a></p>\n<hr>\n<p>*<a href=\"/distinct\">foo*</a></p>\n<hr>\n<p><a href=\"/ascii\">case15a b</a> <a href=\"/ascii\">case15a﻿b</a></p>\n<hr>\n<p><a href=\"/distinct\">x</a> <img src=\"/distinct\" alt=\"alt\"></p>\n<hr>\n<p><a href=\"/distinct\">case17a﻿b</a> <a href=\"/distinct\">case17a b</a></p>\n<hr>\n<p>*<a href=\"/ascii\">foo*</a></p>\n<hr>\n<p>*<a href=\"/distinct\">foo*</a></p>\n<hr>\n<p><a href=\"/ascii\">case20a b</a> <a href=\"/ascii\">case20a\u000bb</a></p>\n<hr>\n<p><a href=\"/distinct\">x</a> <img src=\"/distinct\" alt=\"alt\"></p>\n<hr>\n<p><a href=\"/distinct\">case22a\u000bb</a> <a href=\"/distinct\">case22a b</a></p>\n<hr>\n<p>*<a href=\"/ascii\">foo*</a></p>\n<hr>\n<p>*<a href=\"/distinct\">foo*</a></p>\n<hr>\n<p><a href=\"/ascii\">case25a b</a> <a href=\"/ascii\">case25a\fb</a></p>\n<hr>\n<p><a href=\"/distinct\">x</a> <img src=\"/distinct\" alt=\"alt\"></p>\n<hr>\n<p><a href=\"/distinct\">case27a\fb</a> <a href=\"/distinct\">case27a b</a></p>\n<hr>\n<p>*<a href=\"/ascii\">foo*</a></p>\n<hr>\n<p>*<a href=\"/distinct\">foo*</a></p>\n<hr>\n<p><a href=\"/ascii\">x</a> <a href=\"/ascii\">x</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 73e1f3f88e; older ones cannot be built).

## Cause
**Cause:** `normalizeLabel` in `src/helpers.ts` used `trim()` and the `\s+` regex (`multipleSpaceGlobal`). `\s` also matches NBSP, U+FEFF and other Unicode spaces. Labels that differ only by those characters were treated as the same label, so the first definition won for both. CommonMark only treats space, tab and line endings as label whitespace.

**Fix:**
- `src/rules.ts`: `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- `src/helpers.ts`: `normalizeLabel` strips a leading or trailing single space with `/^ | $/g` instead of `trim()`.

I rebuilt with `npm run build:esbuild`. `.crew/repro.mjs` now passes, with all 2071 spec tests and 291 unit tests passing. I didn't run lint or the type checks.

The standalone check passed with exit 0. I ran the build, the spec tests, the unit tests and `.crew/repro.mjs` as one chain, with no pipe, and every step succeeded. The fix is unchanged: `normalizeLabel` now collapses and trims only space, tab, CR and LF, so NBSP and U+FEFF no longer merge distinct labels.

## Fix
Branch crew/case-005-20261223085228, commit 65e7d9836513dc68efc69f79085db25eaf64db9f.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..612bc66f 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,7 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  return label.replace(other.multipleSpaceGlobal, ' ').replace(/^ | $/g, '').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {
diff --git a/src/rules.ts b/src/rules.ts
index 304e56e2..9aaaefc0 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -57,7 +57,7 @@ export const other = {
   newLineCharGlobal: /\n/g,
   tabCharGlobal: /\t/g,
   leadingSpaceTab: /^[ \t]+/,
-  multipleSpaceGlobal: /\s+/g,
+  multipleSpaceGlobal: /[ \t\r\n]+/g,
   blankLine: /^[ \t]*$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Invisible characters:** The invisible characters in the prompt's input didn't survive, so I couldn't run it byte for byte. I probed with reconstructed inputs instead.
- **Whitespace labels:** Labels with NBSP, EM SPACE (U+2003), BOM, ZWSP, ideographic space, NEL, VT, FF and FS now stay distinct from ASCII-space labels. They no longer match the plain label. This held for full `[a b]`, collapsed `[a b][]` and `![alt][..]` references.
- **`*[foo*][label]` pattern:** If the label has a non-ASCII space and only the plain definition exists, it stays unmatched and renders as `<em>[foo</em>][label]`. If the definition has the same character as the reference, it links as `*<a>foo*</a>`.
- **Duplicate definitions:** For identical labels the first definition wins, which is the old behavior and unchanged.
- **ASCII whitespace:** Runs of ASCII space, tab and newline inside a label still collapse. `[x][a \t b]` and `[x][a\n b]` both resolve to `[a b]`, as the last case in the input expects. Case folding of `[A  B]` still matches.
- **Unicode case folding:** `[ß]` and `[SS]` match, and so do `[İ]` and `[i̇]`. I only noted this and didn't compare it against a reference.
- **Mixed whitespace runs:** A run of ASCII spaces around a single NBSP, such as `[x][a \u00a0 b]`, doesn't match `[a b]`. That fits NBSP being non-collapsing.
- **Regression tests:** After `npm run build:esbuild`, `npm run test:specs` and `npm run test:unit` pass. The unit run reports 2071 tests, 0 fail.

`git diff HEAD -- src` showed no source changes, so I assume the fix is already committed.

My scripts are `.crew/probe/p.mjs` and `.crew/probe/q.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
