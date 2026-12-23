# Report: case-038

Run: case-038-20261223072116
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
**Cause:** In `src/rules.ts`, the task-list regexes `listIsTask` and `listReplaceTask` only allowed spaces after `[ ]`/`[x]`. A tab after the marker, as in `- [ ]<tab>item`, meant the item wasn't recognized as a task. Commit e136da7 preserved tabs in list item content, so a tab can now reach these regexes.

**Fix:** Both regexes now accept `[ \t]+` after the marker instead of ` +`.

**Checks:** After `npm run build:esbuild`, `.crew/repro.mjs` exits 0 with "PASS". The spec suite (1969 tests) and the unit suite (227 tests) pass with no failures.

I didn't run lint, the type checks or `npm run test:recheck` (the regex backtracking scan). The change only widens a character class, so I don't expect new backtracking.

The fix is in and verified. I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` as a single command, and it exited 0 (confirmed pass).

The fix is the same as before: `listIsTask` and `listReplaceTask` in `src/rules.ts` now accept `[ \t]+` after the checkbox marker, not just spaces. Earlier, `.crew/repro.mjs` printed "PASS".

## Fix
Branch crew/case-038-20261223072116, commit cf6267a49f913213a5b1443a3a4d5cb79eba43b5.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 16 inputs through `new Marked({silent:true}).parse()`.

- **Reported input:** `- [ ]\titem`, `- [x]\titem` and `- [X] \titem` each render the checkbox followed by the item text, as expected.
- **Similar inputs:** these also render a checkbox correctly:
  - the reported case in a loose list
  - an ordered list item (`1. [x]\tfoo`)
  - a tab after the list marker (`-\t[ ]\titem`)
  - two tabs after the checkbox
  - bold text after the checkbox
  - a nested task list
  - a continuation line under the item
- **Inputs that used to work:** `- [ ] item` still gives a checkbox. `- [ ]item` (no space) and bare `- [ ]` or `- [x]` (nothing after the checkbox) stay plain text. A checkbox followed only by whitespace (`- [ ]\t` or `- [ ] \t `) also stays plain text.

The fix is in `src/rules.ts`, where `listIsTask` is now `/^\[[ xX]\][ \t]+\S/`. `git diff` was empty and HEAD is "crew attempt 1", so the fix was already committed before I started. I only added the probe script `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
