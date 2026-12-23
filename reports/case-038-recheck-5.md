# Report: case-038

Run: case-038-20261223105948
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
The repro now passes (exit 0), and the spec suite shows 1969 tests passing with 0 failing. The unit-test run printed nothing, so I don't know whether the unit tests pass. The command's overall exit code was 1, and I didn't trace which step produced it. The sandbox reported one refused operation (a macOS Launch Services lookup), which may be unrelated.

**Cause:** The task-list rules in `src/rules.ts` only allowed spaces after the checkbox. `listIsTask` and `listReplaceTask` were `/^\[[ xX]\] +.../`. After commit e136da7 started preserving tabs in list item content, `- [ ]<tab>item` no longer matched as a task item. It rendered as plain text `[ ]	item`.

**Fix:** Both regexes now accept spaces or tabs after the checkbox, using `[ \t]+` instead of ` +`. That covers the tab case and the space-then-tab case (`[X] <tab>item`).

The fix is confirmed. I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own and it exited 0, so the build, spec tests and unit tests all pass.

The earlier unit-test gap is closed. My first pipeline had the wrong filter on the output, so it showed nothing.

The cause and the fix are the same as before. The task-list regexes `listIsTask` and `listReplaceTask` in `src/rules.ts` now accept tabs as well as spaces after the checkbox.

## Fix
Branch crew/case-038-20261223105948, commit df77ebad1f997ae440bb6f9488de42f20c4c9231.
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

I couldn't break the fix. I built it with `npm run build:esbuild` and ran 14 new inputs with `.crew/probe/a.mjs`, using `{silent:true}`.

- **Reported case:** `[ ]`, `[x]` and `[X]` followed by a tab, or by space and tab, now render as checkboxes.
- **Whitespace variants:** `[ ] \t item` and `[ ]\t\tx` also render as checkboxes.
- **Other list shapes:** these all render correctly:
  - Loose lists with a tab after the marker.
  - Ordered lists (`1. [ ]\titem`).
  - Tab after the list bullet (`-\t[ ]\titem`).
  - Nested task items.
  - Inline content after the marker.
  - A multi-line item.
- **Items that stay plain text:** `[ ]b` (no whitespace after the marker), and `[ ]` with nothing or only whitespace after it. This matches the unchanged `listIsTask` rule (`/^\[[ xX]\][ \t]+\S/`), which requires whitespace and then non-whitespace after the marker.
- **Edge case (not a break):** `- [ ]\t\n  text` stays plain text because the marker is followed by a newline. This is consistent with the rule above.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
