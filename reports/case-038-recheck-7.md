# Report: case-038

Run: case-038-20261223153517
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
The cause was in `src/rules.ts`. The task-checkbox regexes `listIsTask` and `listReplaceTask` only accepted spaces after `[ ]` or `[x]`. A tab after the marker, or a space followed by a tab, meant the item wasn't treated as a task and the `[ ]`/`[x]` stayed as plain text.

I changed `+` to `[ \t]+` in both regexes, so spaces or tabs now work.

`.crew/repro.mjs` now prints PASS and exits 0, and the 1969 spec tests pass. I didn't run the unit tests (`npm run test:unit`), the lint or the type check.

The shell output also showed one sandbox refusal, a macOS Launch Services lookup. I didn't investigate it, and the build and repro still completed.

The build, spec tests and unit tests all passed, and the combined command exited 0. `.crew/repro.mjs` printed PASS earlier. I didn't run the lint or the type check.

The fix is unchanged. In `src/rules.ts`, the task-checkbox regexes `listIsTask` and `listReplaceTask` now accept spaces or tabs after `[ ]` or `[x]` (`[ \t]+` instead of ` +`).

## Fix
Branch crew/case-038-20261223153517, commit c157be709ef3eba2a608fdd4c8ce474ecca8b53c.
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

I couldn't break the fix. The reported input now produces the expected HTML, and `npm run test:specs` passes (1969 of 1969).

I rebuilt with `npm run build:esbuild` and ran probes in `.crew/probe/`. The fix is a two-line change to the task regexes in `src/rules.ts`: `listIsTask` and `listReplaceTask` now use `[ \t]+`.

What I tried (all with `silent:true`):
- **Tab, double tab, mixed space and tab, uppercase `[X]`:** each gives a checkbox.
- **Ordered lists, nested task lists, inline content after the marker:** inline content such as `**b**` and code spans still renders. Ordered and nested items get checkboxes.
- **Loose lists:** the checkbox still lands inside the `<p>`.
- **`gfm:false`:** no checkboxes, so that behaviour is unchanged.
- **Items that should not become tasks:** `- [ ]`, `- [ ]\t` and `- [ ] \t` followed by nothing, and `[ ]` followed by a newline, all stay plain text. They behave the same as the all-space forms did before.
- **Tab followed by a non-breaking space:** the item stays plain text. The `\S` check treats a non-breaking space as whitespace, and that check is unchanged.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
