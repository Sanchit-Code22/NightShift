# Report: case-041

Run: case-041-20261222221552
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
The bug is fixed: `.crew/repro.mjs` now prints PASS and exits 0, and the spec tests (1963) and unit tests (223) all pass. I didn't run lint or the type check.

**Cause:** `normalizeLabel` in `src/helpers.ts` didn't collapse runs of whitespace. When the lexer masked reflinks before emphasis handling, `[my  ref]` (double space) or `[my\nref]` (newline) didn't match the definition `my ref`. The reflink therefore wasn't masked, and the `*` inside the link text wrongly paired as emphasis. The tokenizer itself collapsed whitespace, so the link rendered anyway, but the masking and the `linkInText` check had already gone wrong.

**Fix:** `normalizeLabel` now replaces `\s+` with a single space before case-folding, so the masking, `linkInText`, the tokenizer and definitions all use the same key.

## Fix
Branch crew/case-041-20261222221552, commit 375a59c02ff2ebfb856a7ac18d4898a3877ad9dc.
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

I'm checking edge cases against the whitespace-normalization fix, and I found one regression.

The fix is a one-line change in `src/helpers.ts`. `normalizeLabel` now collapses runs of whitespace with `.replace(/\s+/g, ' ')`.

- **Reported input:** `*[foo*][my  ref]` and the other three cases now give the expected output.
- **Variants that held:**
  - `_` and `**` delimiters, and a bare `[foo*]` shortcut reference.
  - Image links and a link inside a code span.
  - Tabs and newlines inside labels.
  - Case-insensitive matching.
  - `[a\ b]`, which correctly stays unmatched.
  - A label of only spaces, which correctly does not become a link.
- **Regression:** `\s` also matches non-breaking spaces and other Unicode whitespace. CommonMark only collapses spaces, tabs and line endings. With `[a\u00a0b]: /u` followed by `[a b]`, the second line now renders as a link. Before the fix it did not. The fix should use `/[ \t\r\n]+/g` instead.
- **Left alone:** `*[foo*][]` with the definition `[foo*]: /u` renders as `<em>[foo</em>][]`, where CommonMark gives `*<a>foo*</a>`. The fix didn't touch the collapsed-reference code (the `[]` form), so this problem was already there. I did not re-test it on the original code.

I only added scripts under `.crew/probe/`. I ran `git stash` by mistake; the stash list is empty, so nothing was stashed and the working tree is unchanged.

VERDICT: BROKEN — input `[a\u00a0b]: /u\n\n[a b]` (non-breaking space in the definition label) now wrongly links.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
