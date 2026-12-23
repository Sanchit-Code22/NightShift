# Report: case-005

Run: case-005-20261222234309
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
**Cause:** `normalizeLabel` in `src/helpers.ts` normalised link labels with `trim()` and `\s+`. JavaScript's `\s` also matches NBSP (U+00A0) and the BOM (U+FEFF), so labels differing only by those characters collapsed into one. CommonMark only treats spaces, tabs and line endings as collapsible whitespace.

**Fix:**
- In `src/rules.ts`, `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- In `src/helpers.ts`, `normalizeLabel` strips a single leading or trailing space after the collapse (instead of `trim()`). It keeps the existing case-fold step.

`.crew/repro.mjs` now passes, and so do the spec tests (2071 pass, 0 fail) and unit tests (291 pass, 0 fail).

My first attempt dropped the case-fold step as well. That broke the `reflink_case_folding` spec and CommonMark example 540, so I restored it.

I fixed the bug, and the standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` now exits 0. That run was a full pass with no pipe. Earlier, `node .crew/repro.mjs` also printed PASS.

The fix is in `normalizeLabel` in `src/helpers.ts`, with a matching change to a regex in `src/rules.ts`. Link labels were being whitespace-normalised with `\s`, which also matches NBSP (U+00A0) and the BOM (U+FEFF). Labels that differ only by those characters were treated as the same label. Now only spaces, tabs and line endings collapse, and the Unicode case-fold step is unchanged.

## Fix
Branch crew/case-005-20261222234309, commit 9ef89ea28156fa10388b6c863f2cfc2473e4cbb3.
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

I couldn't break the fix. The build succeeded, and `npm run test:specs` and `npm run test:unit` both passed (2071 unit tests, 0 failures).

The fix is in `src/helpers.ts` and `src/rules.ts`. `normalizeLabel` now collapses only space, tab, CR and LF, then strips a leading or trailing space. Before, `\s+` and `trim()` also folded NBSP and other Unicode spaces.

I probed these new inputs with scripts in `.crew/probe/`, and each gave the right output:
- **Tab and newline folding:** `[x][ASCII \t b]` and `[x][ascii\n b]` both match `[ascii b]`.
- **Unicode spaces:** a label with NBSP, U+2003, U+2028, VT or a BOM stays distinct from the ASCII-space label. The `*[foo*][label]` form behaves correctly with an NBSP label.
- **Case folding:** `ß`/`SS`/`ẞ` and `À`/`à` match, and `Ǆ` matches `ǆ`.
- **Edge cases that still work:** a lone `\r` inside a label, labels with leading or trailing spaces, an empty `[ ]` label, `![x][A\tB]`, and `[__proto__]`/`constructor` references. First-definition-wins for duplicates still holds.

I did not run your full input file character for character. I only checked the individual cases above.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 88 s.
