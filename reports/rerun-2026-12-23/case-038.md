# Report: case-038

Run: case-038-20261222221228
Outcome: **solved** (fixed on attempt 1)
Confidence: **100 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<h1>tab after the marker</h1>\n<ul>\n<li><input disabled=\"\" type=\"checkbox\"> item</li>\n<li><input checked=\"\" disabled=\"\" type=\"checkbox\"> item</li>\n</ul>\n<h1>space and tab after the marker</h1>\n<ul>\n<li><input checked=\"\" disabled=\"\" type=\"checkbox\"> item</li>\n</ul>\n"
actual:   "<h1>tab after the marker</h1>\n<ul>\n<li>[ ]\titem</li>\n<li>[x]\titem</li>\n</ul>\n<h1>space and tab after the marker</h1>\n<ul>\n<li>[X] \titem</li>\n</ul>\n"
```

## Time of death
Commit e136da7c7dedcb58af046086005f89350020c416 ("fix: preserve internal tabs in list item content (#4086)"), verified: the test fails here and passes at its parent.

## Cause
The bug is fixed. `node .crew/repro.mjs` prints PASS and exits 0, and the spec and unit tests all pass (1969 tests, 0 failures).

**Cause:** Commit e136da7 changed how tabs are handled in list items. The task-checkbox regexes in `src/rules.ts` still required plain spaces after `[ ]`, `[x]` or `[X]`. With a tab after the marker, the item was never recognised as a task, so the checkbox text stayed in the output.

**Fix:** In `src/rules.ts`, I changed `listIsTask` from `/^\[[ xX]\] +\S/` to `/^\[[ xX]\][ \t]+\S/`. I made the same change to `listReplaceTask`. Both now accept spaces or tabs after the marker.

I rebuilt with `npm run build:esbuild` before testing. The build rewrote the git-ignored files in `lib/`, so a commit won't include them.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one chain, and it exited 0. That covers the build, the spec tests, the unit tests and the repro script.

## Fix
Branch crew/case-038-20261222221228, commit 9327a2f6e462af70984d520619b6b839d3bc8184.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index b37b508a..aa23c9b4 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -64,8 +64,8 @@ export const other = {
   blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
   blockquoteMarkerWhitespace: /^( {0,3}>)([ \t]+)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
-  listIsTask: /^\[[ xX]\] +\S/,
-  listReplaceTask: /^\[[ xX]\] +/,
+  listIsTask: /^\[[ xX]\][ \t]+\S/,
+  listReplaceTask: /^\[[ xX]\][ \t]+/,
   listTaskCheckbox: /\[[ xX]\]/,
   anyLine: /\n.*\n/,
   hrefBrackets: /^<(.*)>$/,

```

## Second opinion
Verdict: HOLDS

The fix held against every new input I tried. I rebuilt with `npm run build:esbuild` and ran the probe script `.crew/probe/a.mjs`, which covers the cases below.

- **Reported input:** the output matches the expected HTML. This includes `- [X] \titem`.
- **Tab variants:** a double tab, mixed space and tab after the marker (`  \t  `), and `1. [x]\tfoo` all give a checkbox.
- **Tab after the list marker:** `-\t[ ]\titem` renders a checkbox.
- **Nested content:** inline content after the tab (bold, code) and a loose item with a following paragraph render correctly. `- [ ]\t- a` and `- [ ]\t# h` keep the text as plain content next to the checkbox. A second `[ ]` after the tab is also left as text.
- **Cases that must not become checkboxes:** `- [ ]item` stays as `[ ]item`. `- [ ]\t` with nothing after it stays as `[ ]`.
- **Other modes:** with `gfm:false`, `[ ]\titem` stays as plain text. Pedantic mode still renders a checkbox.

The only change I found is in `src/rules.ts`: `listIsTask` and `listReplaceTask` now accept `[ \t]+` after the bracket, where they previously needed a space.

I didn't run the repo's spec or unit test suites, only my probe cases.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 48 s.
