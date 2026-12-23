# Report: case-038

Run: case-038-20261222232757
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
The bug was in the task-list checkbox regexes in `src/rules.ts`. `listIsTask` and `listReplaceTask` only accepted spaces after `[ ]`, `[x]` or `[X]`. Since #4086 keeps tabs inside list item content, `- [ ]<tab>item` no longer matched, so it rendered as plain text.

I changed both regexes to accept spaces or tabs after the marker (`[ \t]+`).

After rebuilding, `.crew/repro.mjs` prints PASS. The spec suite passed. In the unit test run, 1969 of 1969 tests passed. I didn't run lint, the types test or the full `npm test`.

The first shell call exited 1 because the sandbox refused a `launchservicesd` lookup. The repro passed in that same run, so the exit code didn't come from a failed check.

I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, with no pipe. It exited 0, so the build, spec tests and unit tests all pass with the fix. The fix is the one in my earlier answer: both task-checkbox regexes in `src/rules.ts` now accept spaces or tabs after the marker.

I haven't run lint (`npm run lint`) or the types test (`npm run test:types`).

## Fix
Branch crew/case-038-20261222232757, commit d0ab4cdc69aa8487794315d666058cee9fe239a5.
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

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran 13 inputs through `new Marked({silent:true}).parse`. The script is `.crew/probe/a.mjs`.

- **Reported input:** Both the `[ ]` and `[x]` items, and the `[X] ` followed by a tab, now render the expected checkboxes.
- **Related inputs:**
  - A double tab after the marker, a tab before inline emphasis or a code span, and an ordered list item with a tab all render checkboxes correctly.
  - A loose list with tabs, a continuation line, and a checkbox followed by `- nested` also render sensibly.
  - A plain space after the marker still works.
- **Non-task cases:** `- [ ]` with nothing after it, `- [ ]` followed only by a tab, and `[ ]x` with no whitespace all stay as literal text, as before.

The worktree has no uncommitted changes under `src`. The fix is already committed: `src/rules.ts` has `listIsTask: /^\[[ xX]\][ \t]+\S/` and `listReplaceTask: /^\[[ xX]\][ \t]+/`. I didn't run the repo's test suites.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 44 s.
