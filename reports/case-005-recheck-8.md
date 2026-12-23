# Report: case-005

Run: case-005-20261223160955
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
Fixed: the repro now prints PASS and exits 0, and the spec suite passes (2071 pass, 0 fail). I ran the unit tests too, and the tool reported that run as passing. I didn't run lint, types or the full `npm test`.

**Cause:** `normalizeLabel` in `src/helpers.ts` used `trim()` and `/\s+/`. Those also strip or collapse non-spec whitespace such as NBSP and the zero-width BOM, so labels that should be distinct (`case0a b` against `case0a b`) were treated as the same. That produced the wrong link targets.

**Fix:** The spec only treats spaces, tabs and line endings as collapsible whitespace in link labels. I changed `multipleSpaceGlobal` in `src/rules.ts` to `/[ \t\r\n]+/g` and added a `labelTrim` regex, `/^[ \t\r\n]+|[ \t\r\n]+$/g`. `normalizeLabel` now uses `labelTrim` instead of `trim()`.

The test run printed a sandbox refusal for opening apps and URLs (macOS Launch Services). The tests passed regardless, so I didn't rerun anything.

## Fix
Branch crew/case-005-20261223160955, commit e08ae9f11465ecdb1afa893e958d32c3cbcbf999.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..c1288f56 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,7 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  return label.replace(other.labelTrim, '').replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {
diff --git a/src/rules.ts b/src/rules.ts
index 304e56e2..b2304c0f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -57,7 +57,8 @@ export const other = {
   newLineCharGlobal: /\n/g,
   tabCharGlobal: /\t/g,
   leadingSpaceTab: /^[ \t]+/,
-  multipleSpaceGlobal: /\s+/g,
+  multipleSpaceGlobal: /[ \t\r\n]+/g,
+  labelTrim: /^[ \t\r\n]+|[ \t\r\n]+$/g,
   blankLine: /^[ \t]*$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it with `npm run build:esbuild` and probed it with scripts in `.crew/probe/`.

The fix (commit e08ae9f1) changes two things:
- **Whitespace set:** `normalizeLabel` now collapses only space, tab, CR and LF. Before, it used `\s`, which also matched NBSP, U+2003 and the BOM.
- **Trim:** it trims with a new `labelTrim` regex limited to that same set.

What I ran:
- **Existing tests:** `test:specs` and `test:unit` pass (2071 tests, 0 failures).
- **Distinct non-ASCII whitespace:** NBSP, U+2003 and U+FEFF no longer match an ASCII-space label, and the two keep separate definitions. This covers full, collapsed and shortcut references, and the `*[foo*][ref]` cases (no link with a mismatched NBSP, a link with a matching label).
- **ASCII whitespace:** tab, a newline plus space, runs of spaces, and leading or trailing spaces still match. `[x][ascii \t b]` and `[x][ascii\n b]` both resolve to `/ascii`.
- **Case folding:** Straße/STRASSE, ẞ/ss, ΑΓΩ/αγω and ς/Σ still match. The first definition still wins for duplicates, and images still resolve.
- **Empty labels:** `[\n]` with `[]: /x` stays plain text.

I only ran the failing input's pieces in small variants. I didn't run the full 30-case input verbatim, because I can't reliably reproduce its invisible characters from the prompt text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
