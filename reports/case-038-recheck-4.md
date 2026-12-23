# Report: case-038

Run: case-038-20261223094458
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
Task list items with a tab after the checkbox (`- [ ]<tab>item`) now render as checkboxes.

**Cause:** two regexes in `src/rules.ts` only accepted spaces after `[ ]`, `[x]` or `[X]`. They are `listIsTask` and `listReplaceTask`. Commit e136da7 started keeping tabs inside list item content, so a tab after the marker no longer matched either one. The item was treated as plain text.

**Fix:** both regexes now accept spaces or tabs after the marker. `listIsTask` changed from `/^\[[ xX]\] +\S/` to `/^\[[ xX]\][ \t]+\S/`, and `listReplaceTask` changed from `/^\[[ xX]\] +/` to `/^\[[ xX]\][ \t]+/`.

**Checks:** I rebuilt with `npm run build:esbuild`. `node .crew/repro.mjs` printed PASS and exited 0. The spec run and the unit run each finished with 1969 tests passing and none failing. Only the unit run's totals were visible; I saw no separate spec totals and did not run lint or type checks.

The build rewrote the git-ignored files in `lib/`, so a fresh checkout would keep the old copies.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit`, run on its own, exited 0. The shell reported it as a confirmed pass. I did not run lint or type checks.

## Fix
Branch crew/case-038-20261223094458, commit 4a7e3e83e73736b11b6f6b23c14e58b8ad540b22.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 17 inputs through `.crew/probe/a.mjs`. All gave sensible output:

- **Reported cases:** `[ ]` and `[x]` followed by a tab, and `[X]` followed by a space and a tab, now render checkboxes.
- **Variants that still work:** a plain space after the marker, several tabs after the marker, and `1.` ordered lists.
- **Checkbox with inline content:** loose lists (blank lines between items), bold and code text, links, and items inside a blockquote.
- **Continuation lines:** an item with a continuation line renders correctly.
- **Marker with nothing after it:** `- [ ]`, `- [ ] ` and `- [ ]<tab>` followed by nothing stay plain text. This matches the `\S` requirement in the rule `listIsTask`.
- **Non-breaking space:** `[ ]` followed by a non-breaking space then `x` stays plain text. This is the same as before.

`git status` showed no uncommitted changes, so I couldn't diff the fix itself. The rule change is in `src/rules.ts` (`listIsTask` and `listReplaceTask` now use `[ \t]+`).

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
