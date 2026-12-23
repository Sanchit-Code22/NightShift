# Report: case-041

Run: case-041-20261223171021
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<p>*<a href=\"/uri\">foo*</a></p>\n<p>*<a href=\"/uri\">foo*</a></p>\n<p>*<a href=\"/uri\">my  ref*</a></p>\n<p>*<a href=\"/uri\">my\nref*</a></p>\n"
actual:   "<p><em>[foo</em>]<a href=\"/uri\">my  ref</a></p>\n<p><em>[foo</em>]<a href=\"/uri\">my\nref</a></p>\n<p><em>[my  ref</em>]</p>\n<p><em>[my\nref</em>]</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 0551ab5968; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, and all 1963 unit tests pass. The spec run's output showed no pass/fail summary, so I can't confirm those results. The exit-1 note on the tool result seems to come from a sandbox refusal in the spec step. I didn't re-run that step.

**Cause:** A definition like `[my ref]: /uri` is stored with its whitespace collapsed (`my ref`). Before inline parsing, `Lexer.#maskSrc` and `linkInText` look up reference labels through `normalizeLabel`. That function trimmed and case-folded but didn't collapse internal whitespace. So `[…][my  ref]` and `[…][my\nref]` weren't recognised as links, and nothing masked their text. The `*` inside the link text then paired with the earlier `*` as emphasis.

**Fix:** In `src/helpers.ts`, `normalizeLabel` now also collapses whitespace runs to a single space. Lookups now match the stored definition key.

The full check passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec and unit suites both pass with the fix. That settles the spec run I couldn't confirm earlier. The fix is the same as before: `normalizeLabel` in `src/helpers.ts` now collapses whitespace runs.

## Fix
Branch crew/case-041-20261223171021, commit 6539ab370e7a90b56839986cd234dd2d52e9ce42.
Changed files: src/helpers.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 49b38693..c0fa3252 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -157,7 +157,7 @@ export function normalizeLabel(label: string) {
   // The spec also asks for leading and trailing spaces, tabs and line endings
   // to be stripped. Doing it here keeps every call site in agreement: the
   // definition and the reference have to normalize to the same key.
-  return label.trim().toLowerCase().toUpperCase().toLowerCase();
+  return label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but I found one new input it gets wrong.

**Fix under test:** commit `6539ab37` changes `normalizeLabel` in `src/helpers.ts` to `label.trim().replace(/\s+/g, ' ')…`. I rebuilt with `npm run build:esbuild` and ran probes from `.crew/probe/` (`a.mjs`, `b.mjs`, `c.mjs`).

**What held:**
- The reported input now matches the expected output exactly.
- Related inputs behaved correctly:
  - `*[foo*][ref]`, `**[foo**][ref]` and `_[foo_][ref]`
  - `![foo*][ref]` and `*![foo*][ref]`
  - `*[foo*]` with a `[foo*]:` definition, and `*[foo*](/u)`
  - `[ a b ]` against `[a b]:`
  - tab, multi-space and newline-with-indent labels
  - `[a\n\nb]`, which stays unlinked as it should
- Mixed-case labels such as `[a  b][]` against `[A B]:` still link.

**What breaks:** `\s` in the regex also matches non-breaking space and other Unicode whitespace. CommonMark collapses only spaces, tabs and line endings. A non-breaking space in a label now matches a definition written with a plain space, and before the fix it did not.
- Input: `[a<U+00A0>b]` followed by `[a b]: /u`
- Actual: `<p><a href="/u">a b</a></p>`, with the non-breaking space inside the link text.
- Expected: no link, because the labels differ.
- Fix: use `/[ \t\r\n]+/g` instead of `/\s+/g`.

**Not a regression:** `*[foo*][]` with `[foo*]: /u` outputs `<em>[foo</em>][]`. CommonMark expects `*<a>foo*</a>`. I didn't rebuild the old code to confirm, but the commit only touches `normalizeLabel`, so this is likely a separate, existing problem with collapsed references.

VERDICT: BROKEN — `[a<U+00A0>b]` with the definition `[a b]: /u` now links when it shouldn't (use a literal non-breaking space).

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
