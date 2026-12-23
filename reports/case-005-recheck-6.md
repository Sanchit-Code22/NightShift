# Report: case-005

Run: case-005-20261223111815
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
The bug is fixed: `node .crew/repro.mjs` now prints "PASS: output is as expected" and exits 0. The spec tests (2071) and unit tests (291) also pass. I did not run lint or the type checks.

**Cause:** `normalizeLabel` in `src/helpers.ts` used `trim()` and `/\s+/g`. Both treat Unicode whitespace (no-break space, BOM and similar) as ordinary spaces. Reference labels that differ only by those characters were therefore treated as the same label. CommonMark only collapses spaces, tabs and line endings.

**Fix:**
- In `src/rules.ts`, `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`.
- In `src/helpers.ts`, `normalizeLabel` now collapses runs with that regex and strips one leading or trailing space. It no longer calls `trim()`.

The standalone run `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the earlier results hold. The build, spec tests and unit tests all passed, and the earlier `node .crew/repro.mjs` run had already passed.

I didn't run lint or the type checks.

## Fix
Branch crew/case-005-20261223111815, commit d0fffc4c506d78772e3ccf987a86d298f8b70b8e.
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

I couldn't break the fix. It is the one commit `d0fffc4c`, which changes `normalizeLabel` in `src/helpers.ts` and `multipleSpaceGlobal` in `src/rules.ts`. Labels now collapse only ASCII space, tab, CR and LF, and trim only a leading or trailing space.

I rebuilt with `npm run build:esbuild`. Then `npm run test:unit` passed (291/291) and `npm run test:specs` passed (2071/2071). My probe is `.crew/probe/p.mjs`.

I did not run the full reported input against the expected output. The non-ASCII whitespace characters in the pasted input may not have survived the paste, so I probed each character directly. I stopped at the probes below, and none gave a wrong result:

- **Non-ASCII whitespace inside a label:** NBSP, U+2003, U+3000, U+200B, U+FEFF, VT, FF, U+0085, U+1680 and U+180E each stay distinct from a plain space. A label containing one matches only a definition with the same character. When both a plain-space definition and a variant definition exist, the reference picks its own.
- **Leading or trailing non-ASCII whitespace:** it is not trimmed. `[<NBSP>a]` does not match `[a]`, and the same holds for the other characters.
- **ASCII runs:** `[A  \t b]` matches the definition `[a b]`. `[a\n b]` and `[a\r\n b]` also match it.
- **Surrounding spaces:** `[ a ]` matches `[a]`, and `[a]` matches the definition `[ a ]`. A leading tab also matches.
- **Case folding:** `[ß]` matches the definition `[ẞ]`.
- **Form feed:** `[a\fb]` no longer matches the definition `[a b]`. That is intended, because form feed is not ASCII label whitespace in CommonMark.

I changed nothing apart from the probe script under `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
