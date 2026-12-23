# Report: case-038

Run: case-038-20261223083415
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
**Cause:** The task-list regexes in `src/rules.ts` (`listIsTask` and `listReplaceTask`) only allowed spaces after `[ ]`, `[x]` or `[X]`. After commit e136da7 started preserving tabs in list item content, `[ ]<tab>item` was no longer recognised as a task item, so no checkbox was rendered.

**Fix:** Both regexes now accept spaces or tabs after the marker (`+` became `[ \t]+`).

I rebuilt with `npm run build:esbuild`. `.crew/repro.mjs` now exits 0, and the spec tests (1969) and unit tests (227) all pass. I didn't run the lint, types or full `npm test` checks.

The fix works. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. My earlier run of the same checks hadn't recorded a verdict.

The edit is in `src/rules.ts`: `listIsTask` and `listReplaceTask` now accept a tab as well as spaces after the `[ ]`, `[x]` or `[X]` marker. I didn't run the lint, types or full `npm test` checks.

## Fix
Branch crew/case-038-20261223083415, commit fb8371dbba4d483f60cc9beb22edfeada6a5499b.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 17 inputs from `.crew/probe/a.mjs`, each with `{silent:true}` and again with `gfm:false`. The output was correct in every case. The `gfm:false` runs showed no checkbox, as expected.

- **Cases that now work:** a tab after the marker, a space then a tab, and two tabs. Each gave a checkbox, with `checked` set for `x` and `X`. A `1.` ordered item, a tab before a link or bold text, a multi-paragraph item and a nested `- [ ]` after a checkbox also came out right.
- **Cases that stay plain text:** `[ ]` followed by nothing, only a tab or space, or a newline gave no checkbox. `[ ]item` with no whitespace and `[ ]` followed by a non-breaking space also gave none.
- **Not checked:** the middle of the output was truncated in the tool result, so I did not see the `- [ ]\t\n  more` case in the `gfm:true` run. The `gfm:false` output for it was plain text, as expected.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
