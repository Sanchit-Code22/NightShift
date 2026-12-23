# Report: case-005

Run: case-005-20261222212023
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
The repro passes and the existing tests still pass: `node .crew/repro.mjs` printed "PASS", the unit tests passed 2071 of 2071, and the output I viewed from the spec run showed no failures. The tool reported exit code 1 for the whole combined command, with a sandbox refusal for opening apps. The repro's own exit code was 0. I didn't run lint or the type check.

**Cause:** `normalizeLabel` in `src/helpers.ts` trimmed and collapsed whitespace with `trim()` and `/\s+/g`. In JavaScript those also match Unicode whitespace such as nbsp, BOM and zero-width characters. Link labels that differ only by those characters were therefore treated as the same label. CommonMark only treats spaces, tabs and line endings as collapsible, so this was wrong.

**Fix:**
- In `src/rules.ts`, `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- In `normalizeLabel`, `trim()` is replaced by stripping a single leading and trailing space after that collapse.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the existing spec and unit tests pass. The repro (`node .crew/repro.mjs`) also printed "PASS" in the earlier run, before that clean check. I didn't run lint or the type check.

The cause was that `normalizeLabel` in `src/helpers.ts` trimmed and collapsed whitespace with `trim()` and `/\s+/g`. In JavaScript those also match Unicode whitespace such as nbsp and BOM. Link labels that differed only by those characters were therefore treated as the same label. CommonMark only treats spaces, tabs and line endings as collapsible.

The fix has two parts:
- **`src/rules.ts`:** `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- **`normalizeLabel`:** it now strips a single leading and trailing space after that collapse, instead of calling `trim()`.

## Fix
Branch crew/case-005-20261222212023, commit 46f5f728a7b08d552dce6c1c829705543206fe17.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..b8fa6565 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,12 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  // Only ASCII spaces, tabs and line endings count; other Unicode whitespace
+  // (nbsp, BOM, ...) is significant, so `trim()` must not be used.
+  let s = label.replace(other.multipleSpaceGlobal, ' ');
+  if (s.charCodeAt(0) === 32) s = s.slice(1);
+  if (s.charCodeAt(s.length - 1) === 32) s = s.slice(0, -1);
+  return s.toLowerCase().toUpperCase().toLowerCase();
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

- **Reported case:** the full input from the task gives output identical to the expected output (character for character) with `{gfm, silent}`. I did not pass `renderExact`.
- **Existing tests:** the spec suite has 2071 tests, all passing. `npm run test:unit` exited 0, but I didn't see its pass count.
- **Extra probes:** every output matched what I expected.
  - nbsp and em-space are significant: `[a\u00a0b]` doesn't match `[A B]`, and a trailing em-space still matches only an identical label.
  - ASCII spaces, tabs, `\r\n` and newlines collapse in labels and references.
  - Case folding still works for `ẞ`/`SS` and `ǆ`/`ǅ`/`Ǆ`.
  - The first definition wins for duplicate labels.
  - Definitions inside blockquotes and lists, and a title on a definition, behave normally.
  - `\f` and `\v` aren't treated as collapsible whitespace, which is consistent with the fix's narrower whitespace set.
  - A label of only nbsp parses as plain text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
