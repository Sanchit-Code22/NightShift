# Report: case-038

Run: case-038-20261223140152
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
Task list items with a tab after the checkbox now render as checkboxes. `.crew/repro.mjs` passes, and the spec tests (1969) and unit tests (227) all pass. I didn't run lint or the type check.

**Cause:** Commit e136da7 left the task-item regexes in `src/rules.ts` matching only spaces after `[ ]`, `[x]` or `[X]`. A tab there meant the item wasn't treated as a task, so `[ ]	item` came out as plain text.

**Fix:** In `src/rules.ts`, I changed `listIsTask` and `listReplaceTask` to accept spaces or tabs (`[ \t]+`) after the checkbox.

The build rewrote the git-ignored files in `lib/`, as the AGENTS.md workflow expects. They aren't part of the change.

The standalone `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests all pass with the fix. The fix is still the `src/rules.ts` change from before.

## Fix
Branch crew/case-038-20261223140152, commit bb9597b05f2f63c7842f1170aa2784d9af267f56.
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

I couldn't break the fix. The reported input now gives exactly the expected HTML, and the spec tests (1969 pass, 0 fail) and unit tests pass. The fix changes `listIsTask` and `listReplaceTask` in `src/rules.ts` from ` +` to `[ \t]+`.

Inputs I tried, all correct:
- **Tabs after the marker:** `[ ]\t\titem` and `[ ] \t \titem` render as a checkbox followed by "item".
- **Ordered and nested lists:** `1. [ ]\titem`, and a nested `- [x]\tbar` under `- [ ]\tfoo`.
- **Loose lists:** items separated by blank lines give a checkbox inside `<p>`, which is correct.
- **Inline content:** `- [ ]\t*em*` and `- [ ]\t\`a\`` keep their emphasis and code.
- **Tab before the bracket:** `-\t[ ]\titem` works.
- **Previous behaviour:** `- [ ]  item` (two spaces) still works.
- **Non-tasks:** `- [ ]item`, `- [ ]\t` (nothing after the tab) and `- [ ]\n  item` stay plain text.
- **Second marker:** `- [ ]\t[x]\tz` gives one checkbox and leaves `[x]\tz` as text.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. `npm run build:esbuild` rewrote the git-ignored files in `lib/`. I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
