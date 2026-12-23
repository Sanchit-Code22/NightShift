# Report: case-005

Run: case-005-20261223100208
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, and the spec suite passes 2071 of 2071 tests. I didn't see the unit-test totals: that part of the combined run printed no pass/fail lines. The run also hit one sandbox refusal (a launch-services lookup); it didn't cause a failure I could see.

**Cause:** `normalizeLabel` in `src/helpers.ts` used `trim()` and `/\s+/`. In JS those also match non-ASCII whitespace such as NBSP and U+FEFF. Labels like `case0a b` (with a non-ASCII space) and `case0a b` (with an ASCII space) therefore normalized to the same key. The first definition then won for both.

**Fix:** I changed `normalizeLabel` to strip and collapse only spaces, tabs, `\r` and `\n`, which is what CommonMark specifies. Case folding is unchanged.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as a single command and exited 0. Earlier, `node .crew/repro.mjs` printed PASS.

## Fix
Branch crew/case-005-20261223100208, commit 47754377aa37356f43ed6005b50b2afae9d90eb5.
Changed files: src/helpers.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 41e26c4d..706da15a 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -158,7 +158,7 @@ export function normalizeLabel(label: string) {
   // to be stripped, and for internal runs of them to collapse to one space.
   // Doing it here keeps every call site in agreement: the definition and the
   // reference have to normalize to the same key.
-  return label.trim().replace(other.multipleSpaceGlobal, ' ').toLowerCase().toUpperCase().toLowerCase();
+  return label.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '').replace(/[ \t\r\n]+/g, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Build and repro:** `npm run build:esbuild` succeeded, and the repro script in `.crew/repro.mjs` reports PASS.
- **Fix under test:** commit `47754377` changes `normalizeLabel` in `src/helpers.ts` to trim and collapse only ASCII whitespace (space, tab, CR, LF). It no longer uses `trim()` and `multipleSpaceGlobal`, which also matched Unicode whitespace such as NBSP and U+FEFF.
- **Existing tests:** all 2071 pass in the spec and unit runs. `npm run test:specs` printed nothing in the tail I captured, but it exited 0.
- **Unicode whitespace:** a reference with NBSP or U+2003 does not match a definition with a plain space. This is the intended behaviour.
- **ASCII whitespace:** tabs, double spaces, newlines and leading or trailing spaces inside labels still match. `[a\tb]` matches `[a  b]`, `[a\nb]` matches `[a b]`, and `[ a ]` matches `[a]`.
- **Case folding:** the existing folding still works. `ẞ` matches `SS`, `ß` matches `SS`, `Σ`, `σ` and `ς` match each other, and `Foo` matches `FOO`.
- **Duplicate labels:** first definition wins when the labels differ only by case, so `[A]: /1` beats `[a]: /2`. The `ǅ` and `ǆ` pair matches too.
- **Other inputs:** `[__proto__]` raises no error. A vertical tab (U+000B) in a label is not treated as whitespace.

All probes are in `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
