# Report: case-030

Run: case-030-20261222220115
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
expected: "<blockquote>\n<pre><code>\tfoo\n</code></pre>\n</blockquote>\n"
actual:   "<blockquote>\n<pre><code>  foo\n</code></pre>\n</blockquote>\n"
```

## Time of death
Commit 2d3899bf7c9e604805c4937b16dd0022480e64ce ("fix: expand a tab after the block quote marker to the next tab stop (#4110)"), verified: the test fails here and passes at its parent.

## Cause
**Cause:** `blockquoteMarkerWhitespace` in `src/rules.ts` matched any run of spaces and tabs after `>`. For `> \tfoo`, a space followed by a tab, the whole run got tab-expanded. The tab turned into spaces before the code block saw it, so the output was `  foo` instead of `\tfoo`.

**Fix:** The regex now only matches when the whitespace after the marker starts with a tab: `/^( {0,3}>)(\t[ \t]*)/gm`. That is the case commit 2d3899b targeted (`>\tfoo`). When the marker is followed by a space, that space is stripped as the optional marker space, and any later tab stays literal.

**Checks:** `node .crew/repro.mjs` now passes and exits 0. The spec tests pass (1993 of 1993) and the unit tests pass (243 of 243). I did not run lint, the type tests or the other `npm test` steps.

The build rewrote the git-ignored `lib/` bundles, so those files changed locally but aren't part of the fix.

## Fix
Branch crew/case-030-20261222220115, commit ea3114e7654c642b01d8d852b5e8da3b177b9346.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 5c799d08..f388280a 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -63,7 +63,7 @@ export const other = {
   // has to be recognized here or a lazy `===\t` becomes a heading.
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g,
   blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
-  blockquoteMarkerWhitespace: /^( {0,3}>)([ \t]+)/gm,
+  blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\][ \t]+\S/,
   listReplaceTask: /^\[[ xX]\][ \t]+/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran 17 new inputs through `new Marked({silent:true}).parse` after a fresh `npm run build:esbuild`. The script is `.crew/probe/a.mjs`.

- **Reported case:** `> ` followed by a tab inside a fenced block now keeps the tab (`\tfoo`), as expected.
- **Similar inputs:** these also keep the tab correctly:
  - two tabs
  - a tab in the middle of a line
  - `~~~` fences
  - nested blockquotes (`> > `)
  - blank lines inside the fence
  - a tab on a later line
- **Inputs that used to work:** these are unchanged:
  - A plain fence with a tab, outside any blockquote, keeps the tab.
  - An indented-code line in a blockquote (`> \tfoo` or `>     foo`) gives `foo`.
  - A paragraph continuation with a tab inside a blockquote behaves as before.
  - `>\tfoo` with no space after `>` gives `  foo`, which matches CommonMark's tab expansion.
  - A fenced block in a list item with `  \tfoo` gives `  foo`, which also matches CommonMark.
- **Ambiguous case:** `>  \tfoo` (two spaces, then a tab) gives ` \tfoo`, with the tab kept raw. CommonMark would probably expand it to `  foo`. This is an obscure edge case and isn't the reported bug.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 45 s.
