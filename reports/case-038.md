# Report: case-038

Run: case-038-20261222190056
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
The repro now passes and exits 0. The spec suite passes all 1969 tests with none failing. My unit-test filter printed no pass or fail line, so I didn't confirm the unit tests.

**Cause:** The task-list regexes in `src/rules.ts` (`listIsTask` and `listReplaceTask`) only accepted spaces after `[ ]`, `[x]` or `[X]`. After commit e136da7 started preserving tabs in list item content, an item like `- [ ]<tab>item` was no longer recognized as a task item.

**Fix:** Both regexes now accept spaces or tabs after the checkbox (`+` became `[ \t]+`).

The build, spec tests and unit tests now pass. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command and it exited 0.

The earlier repro run also printed `PASS: output is as expected`.

The cause and fix are as I described before. The task-list regexes `listIsTask` and `listReplaceTask` in `src/rules.ts` only accepted spaces after the checkbox. They now accept spaces or tabs.

## Fix
Branch crew/case-038-20261222190056, commit b188b975146a5229ce771e06dc9055206cfb0115.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 18 inputs through `.crew/probe/a.mjs` with `{silent:true}`.

- **Reported input:** `[ ]`, `[x]` and `[X] ` followed by a tab now render checkboxes. The body text is `item`.
- **Tab combinations:** a tab after the dash, a double tab, and a tab before `**bold**`, a link or a code span all behave correctly. So do ordered-list items and task items inside a loose list.
- **Nested task list:** a tab-marked item with a nested tab-marked sublist renders both checkboxes.
- **Still plain text, as expected:** `- [ ]\t` with nothing after it, `- [ ]x`, and `- [ ]` followed by a newline all render as literal `[ ]`.
- **Unchanged:** the plain-space forms (`- [ ] item`, `- [ ]  item`) still render as before.
- **Edge cases worth knowing:** `- [ ]\t- [x]\tnested` renders one checkbox with the text `- [x]	nested`, which I take to be correct. The non-breaking-space variant (`- [ ]\u00a0item`) renders as literal text. I didn't compare either against the unmodified build.

I did not run the repo's test suite.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
