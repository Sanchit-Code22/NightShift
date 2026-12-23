# Report: case-005

Run: case-005-20261222224001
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
The repro now passes (exit 0), and the existing tests pass. The spec and unit runs showed no failures; I only saw the unit run's counts (2071 pass, 0 fail). The repro line printed the exit code 0 only after I chained commands, so I didn't see the spec run's summary line. Its output showed no failures.

**Cause:** `normalizeLabel` in `src/helpers.ts` used `trim()` and the `\s+` regex `multipleSpaceGlobal` (in `src/rules.ts`) to normalize link labels. Both treat non-breaking spaces, BOMs and other Unicode whitespace as ordinary spaces. As a result, labels like `a b` (with a non-ASCII space) and `a b` (with a plain space) were merged into the same reference.

**Fix:**
- `multipleSpaceGlobal` is now `/[ \t\r\n]+/g`, so only spaces, tabs and line endings collapse.
- `normalizeLabel` now strips at most one leading and one trailing space after collapsing, instead of calling `trim()`.

I did not run lint or the type check.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0.

The repro (`node .crew/repro.mjs`) printed "PASS" in the earlier run. I didn't re-run it separately after this one. I also didn't run lint or the type check.

Link labels now treat only spaces, tabs and line endings as whitespace, so a label containing a non-breaking space or BOM no longer matches the same label with a plain space.

## Fix
Branch crew/case-005-20261222224001, commit 4faa362691923bb11914caa00458774ab2d864e7.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..cdb28cd5 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,11 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  // Only spaces, tabs and line endings count; other Unicode whitespace is kept.
+  const collapsed = label.replace(other.multipleSpaceGlobal, ' ');
+  const start = collapsed.charCodeAt(0) === 32 ? 1 : 0;
+  const end = collapsed.length > start && collapsed.charCodeAt(collapsed.length - 1) === 32 ? -1 : undefined;
+  return collapsed.slice(start, end).toLowerCase().toUpperCase().toLowerCase();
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

- **Build and tests:** I ran `npm run build:esbuild`, then `npm run test:specs` and `npm run test:unit`. The build and both test runs passed (2071 unit tests, 0 failures).
- **Whitespace variants:** I tried NBSP, U+3000, U+000B, U+000C, U+FEFF, U+200B, U+0085 and U+2028 in labels. Each stays distinct from an ASCII space. Plain, `[]` and `![]` reference forms all matched the right definition.
- **Emphasis cases:** `*[foo*][label]` gives `<em>[foo</em>][label]` when the definition differs only by that character. It gives `*<a>foo*</a>` when the labels match exactly.
- **Plain-label cases still work:**
  - tab and newline runs collapse to one space;
  - labels with leading or trailing spaces match;
  - `ẞ` matches `SS`;
  - an escaped `\]` in a label;
  - a definition whose URL is on the next line;
  - `[__proto__]` and `[constructor]`, which don't misbehave.

One caveat: I couldn't copy the exact invisible characters from your input, so I probed with my own substitutes instead of running that exact text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
