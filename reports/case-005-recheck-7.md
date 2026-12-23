# Report: case-005

Run: case-005-20261223143745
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
The repro passes and the spec tests pass (2071 of 2071). I didn't read a unit-test result. My grep for the unit-test summary printed nothing, and I didn't rerun it.

**Cause:** `normalizeLabel` in `src/helpers.ts` built the link-label key with `trim()` and the regex `/\s+/g` (`multipleSpaceGlobal` in `src/rules.ts`). Both also match Unicode whitespace such as NBSP and the BOM (U+FEFF). So labels that differ only by those characters, like `case0a b` with an NBSP and the same label with an ordinary space, got the same key. That made the first definition win for both references. CommonMark only strips and collapses spaces, tabs and line endings.

**Fix:**
- `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- `normalizeLabel` strips leading and trailing spaces with `.replace(/^ | $/g, '')` instead of `trim()`.

I didn't touch `lib/` or any test files. `npm run build:esbuild` ran before the repro and tests.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, and the tool recorded it as a confirmed pass. The repro (`node .crew/repro.mjs`) printed "PASS: output is as expected" earlier, after the same change.

## Fix
Branch crew/case-005-20261223143745, commit 85d9a6dfd0575598c2c38e0b1f917fd480825e57.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..a2fd793e 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,9 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  // Only spaces, tabs and line endings count; `trim()` and `\s` would also eat
+  // Unicode spaces such as NBSP, merging labels that are distinct.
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

The fix held. I couldn't break it.

- **Repro:** I rebuilt with `npm run build:esbuild`. `.crew/repro.mjs` passes with output as expected.
- **What the fix does:** `normalizeLabel` now collapses and trims only space, tab, CR and LF. It no longer uses `\s` or `trim()`, which also swallowed NBSP, the BOM character U+FEFF and similar characters.
- **New inputs:** `.crew/probe/p1.mjs` tried several variants. Everything behaved as expected:
  - NBSP, U+FEFF, em space (U+2003), ideographic space (U+3000), U+2028 and U+0085, in the middle, leading or trailing position of a label. Each stays distinct from a plain space.
  - Mixed runs of space, tab and newline collapse to one space.
  - Leading and trailing spaces in a label are trimmed on both the reference and the definition.
  - Case folding still works: `ß` matches `SS`.
  - When two definitions have the same label, the first one wins.
  - Collapsed and shortcut references (`[a b][]`, `[a][ b ]`), and multi-line labels, still resolve.
- **Edge case:** VT and FF no longer collapse or match a plain space. That matches how CommonMark's reference implementation (commonmark.js) normalizes labels, so I don't count it as a break.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 66 s.
