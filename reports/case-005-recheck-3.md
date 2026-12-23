# Report: case-005

Run: case-005-20261223073834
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
The repro now passes (exit 0), and the existing tests pass too. I ran the spec and unit suites, which gave 2071 passing and 0 failing, and left lint and the type check unrun.

**Cause:** `normalizeLabel` in `src/helpers.ts` trimmed labels with `.trim()` and collapsed runs of whitespace with `/\s+/g`. Both treat non-ASCII whitespace such as NBSP and the BOM as whitespace, so distinct labels like `case15a b` and `case15a<invisible char>b` normalized to the same key. A reference then resolved to the wrong definition.

**Fix:**
- In `src/rules.ts`, `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`. I also added a `labelEdgeSpace` rule that strips leading and trailing space, tab, CR and LF.
- `normalizeLabel` now uses `labelEdgeSpace` instead of `.trim()`.

The fix works. I reran the build, spec tests, unit tests and `.crew/repro.mjs` as one chain with no pipe, and it exited 0, so every step passed. I didn't run lint or the type check.

## Fix
Branch crew/case-005-20261223073834, commit 9da960e76852c0000a9ba035fda06f6227dbf564.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..18163ca1 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,7 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  return label.replace(other.labelEdgeSpace, '').replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {
diff --git a/src/rules.ts b/src/rules.ts
index 304e56e2..00657f4a 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -57,7 +57,8 @@ export const other = {
   newLineCharGlobal: /\n/g,
   tabCharGlobal: /\t/g,
   leadingSpaceTab: /^[ \t]+/,
-  multipleSpaceGlobal: /\s+/g,
+  multipleSpaceGlobal: /[ \t\r\n]+/g,
+  labelEdgeSpace: /^[ \t\r\n]+|[ \t\r\n]+$/g,
   blankLine: /^[ \t]*$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it and tried about 60 new inputs with probe scripts in `.crew/probe/`. I haven't diffed the exact case input from the task, because I didn't have its exact Unicode characters.

- **Existing suites:** `npm run test:specs` and `npm run test:unit` both pass (2071 tests, 0 failures).
- **Unicode whitespace in labels:** I tried NBSP, em space, ideographic space, zero-width space, BOM, NEL and the Ogham space mark. Each is kept distinct from an ASCII space when it appears in a definition or in a reference. The distinct labels resolve to their own definitions in full, collapsed and shortcut reference forms, and in images.
- **Emphasis case:** `*[foo*][label]` gives `<em>[foo</em>][label]` when the label is undefined and a link when it is defined. This held for each of the whitespace characters above.
- **ASCII whitespace:** tabs and newlines inside labels collapse, so `[x][ascii \t b] [x][ascii\n b]` gives `/ascii` twice. This matches the expected last line.
- **Case folding:** `A` and `a`, `ẞ` and `ss`/`ß`, `Σ` and `ς`/`σ`, and `ǅ` and `ǆ` all match each other. When a label is defined twice, the first definition wins. `__proto__` and `constructor` don't crash and don't resolve.
- **Regressions:** plain labels, such as `[a][]` with duplicate definitions, behave as before.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
