# Report: case-038

Run: case-038-20261223170516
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
The bug is fixed. The repro script prints PASS and exits 0, and the existing spec suite passes (1969 tests, 0 failures).

**Cause:** the task-list regexes in `src/rules.ts` (`listIsTask` and `listReplaceTask`) only accepted spaces after `[ ]`, `[x]` or `[X]`. After commit e136da7 started preserving tabs in list item content, an item like `- [ ]<tab>item` no longer matched. It was left as plain text instead of becoming a checkbox.

**Fix:** both regexes now accept spaces or tabs after the marker (`+` became `[ \t]+`).

I only re-ran the spec suite after the change. The unit test run (`npm run test:unit`) printed no pass or fail summary, so I can't confirm it passed. I haven't run lint, the types check or the other test scripts.

The fix holds. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own and it exited 0. That covers the build, the spec suite and the unit tests, which my earlier run had left unconfirmed.

The cause and fix are unchanged. The task-checkbox regexes in `src/rules.ts` only accepted spaces after the marker, so I changed them to accept spaces or tabs.

I haven't run lint or the types check.

## Fix
Branch crew/case-038-20261223170516, commit 340487859915237595f3a34cce35dcbb718726c2.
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

I couldn't break the fix. I ran the exact input from the bug report, and it produced the expected HTML.

I also tried these variants, and each gave sensible output:
- A tab after the marker, a space then a tab, and a tab before the marker (`- \t[ ]\titem`, `-\t[ ]\titem`).
- Ordered lists, `*` bullets, a tab followed by more spaces, and inline formatting after the checkbox.
- Nested task items, multi-line items, and loose lists with blank lines. Loose lists render `<p>` as usual.
- Empty task items (`- [ ]\t`, `- [x]\t`). They stay as plain text, matching the existing behaviour for `- [ ]` with no content.
- `gfm:false`. It keeps the plain `[ ]` text.

The probe scripts are `.crew/probe/t.mjs` and `.crew/probe/u.mjs`. `git diff HEAD -- src` was empty, so the fix is already committed. The build itself rewrote the git-ignored `lib/` files, and I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
