# Report: case-005

Run: case-005-20261222174605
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
I fixed the bug: `.crew/repro.mjs` now exits 0.

**Cause:** `normalizeLabel` (`src/helpers.ts`) matched link labels using JavaScript's `\s` and `trim()`. Both treat characters such as non-breaking space, em space, U+2028, U+FEFF, vertical tab and form feed as ordinary spaces. Labels that CommonMark considers different were therefore merged into one, so references resolved to the wrong definition, or resolved when they shouldn't have.

**Fix:** label normalization now collapses and strips only spaces, tabs and line endings (`src/rules.ts` and `src/helpers.ts`). This also applies in pedantic mode, which uses the same function.

**Checks:**
- The build, spec tests (2071 passed), unit tests (291 passed), UMD, CJS and type checks all ran without failures.
- Lint reports one spacing error, in `.crew/repro.mjs` at line 27. I left it because you asked me not to change test files.
- The sandbox logged one blocked macOS launch-services lookup during the run. The one failure I saw was the lint error, which is unrelated.

I didn't add a regression spec, since you asked me not to change test files.

I fixed the label-matching bug. The one check still failing is lint, on a file I didn't change.

**Cause:** link labels were normalized with JavaScript's `\s` and `trim()`, which treat non-breaking space, em space, U+2028, U+FEFF, vertical tab and form feed as ordinary spaces. References could therefore resolve to the wrong definition, or resolve when they shouldn't.

**Fix:** only spaces, tabs and line endings are now collapsed and stripped (`src/rules.ts`, `src/helpers.ts`). This applies in pedantic mode too.

**Checks:**
- **Passing:** the repro, build, 2071 spec tests, 291 unit tests, and the UMD, CJS and type checks.
- **Failing:** `npm run test:lint` reports one error, a missing-space rule at `.crew/repro.mjs:27`. That file is the supplied repro test, not part of my change, so I left it alone. Lint reported no other problems.

## Fix
Branch crew/case-005-20261222174605, commit 54919c202f4bd1eb0004ecfa02a87ad42752d89c.
Changed files: src/helpers.ts, src/rules.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..41b93580 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,7 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  return label.replace(other.multipleSpaceGlobal, ' ').replace(other.outerSpaceGlobal, '').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {
diff --git a/src/rules.ts b/src/rules.ts
index 304e56e2..7778c9cf 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -57,7 +57,9 @@ export const other = {
   newLineCharGlobal: /\n/g,
   tabCharGlobal: /\t/g,
   leadingSpaceTab: /^[ \t]+/,
-  multipleSpaceGlobal: /\s+/g,
+  // only spaces, tabs and line endings: other whitespace is significant in link labels
+  multipleSpaceGlobal: /[ \t\n\r]+/g,
+  outerSpaceGlobal: /^ | $/g,
   blankLine: /^[ \t]*$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   textIndentedContinuation: /^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The case input's output matches the expected output character for character, and the spec tests (2071) and unit tests (291) pass.

**New inputs:**
- **Fuzzing:** 477,372 checks of generated labels across full, collapsed, shortcut and image references, inside emphasis, strong, strikethrough, quotes, lists, tables, headings and links. I compared each with the CommonMark rule, where only spaces, tabs and line endings collapse or get trimmed.
- **Two mismatch patterns, both present before the fix:** the previous commit's build gives identical output for each.
  - `[o [x][\]] o](/outer)` with `[\]]: /dest` links the outer text instead of the inner reference.
  - `- q [x][.\n\v\nẞ] q`, with a vertical tab alone on a line, splits the list item as if the line were blank.
- **Targeted cases:** CRLF and CR line endings, multiline definitions, padded labels, lazy blockquote lines and `__proto__` all behave as before.

**Behaviour changes to know about** (all follow from the same rule, so I don't count them as failures):
- A non-breaking space at the edge of a label now counts: `[x][\u00a0foo]` no longer matches `[foo]: /u`.
- `[a b]` and `[a\u00a0b]` are now separate definitions.
- This also applies with `pedantic: true`, where `[x][a\u00a0b]` no longer matches `[a b]: /u`. If pedantic mode should keep the old looser matching, this needs a decision.

I changed no project files. `npm run build:esbuild` and the unit tests' build rewrote the ignored output in `lib/`. My scripts are in `.crew/probe/`, and `diff.mjs` also builds a copy of the pre-fix source in `.crew/probe/old/`.

VERDICT: HOLDS

No further check is needed. The only file written after the spec and unit tests passed was my own script, `.crew/probe/exact.mjs`. I ran it, and it confirmed that the case input's output matches the expected output exactly. No project source or test files changed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 116 s.
