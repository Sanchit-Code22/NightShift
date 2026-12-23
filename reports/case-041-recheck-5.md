# Report: case-041

Run: case-041-20261223110406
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, and the spec tests (1963) and unit tests (223) all pass. I didn't run lint or the type check.

**Cause:** `normalizeLabel` in `src/helpers.ts` only trimmed and case-folded a reference label. It didn't collapse internal whitespace, so `[my  ref]` and `[my\nref]` didn't match the definition `[my ref]`. `Tokenizer.reflink` did collapse whitespace itself, but `Lexer.#maskSrc` and `linkInText` looked labels up without doing so. The masking step therefore didn't mask these reference links, and the `*` inside them was parsed as emphasis.

**Fix:** `normalizeLabel` now also collapses runs of whitespace to a single space. The masking and link-in-text lookups use the same key as the definition and the reference.

The fix holds. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the build, spec tests, unit tests and the repro.

The fix is the one-line change in `normalizeLabel` in `src/helpers.ts`. It now collapses runs of whitespace to a single space, so `[my  ref]` and `[my\nref]` match the definition `[my ref]`.

I still haven't run lint or the type check.

## Fix
Branch crew/case-041-20261223110406, commit 0052e75ecfac650ba0251f8061e2cfe7d5f3aa2b.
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

The fix handles the reported input, but it fails on a collapsed reference link.

I built with `npm run build:esbuild` and ran probes from `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The reported input now gives the expected output. These similar inputs also work:
- `*[foo*][ref]`
- `*[foo*]`
- `*[foo*](/u)`
- `**[foo**][ref]`
- `_[foo_][ref]`
- `*![foo*][ref]`
- case-insensitive labels
- `[*foo*][ref]`
- `*[foo][ref]*`

**Failure:** `*[foo*][]` with the definition `[foo*]: /uri` gives `<p><em>[foo</em>][]</p>`. The expected output is `<p>*<a href="/uri">foo*</a></p>`, the same shape as the reported cases but with `[]` as the label. By contrast, `[foo*][]` without the leading `*` renders correctly. I did not check whether this also failed before the fix.

`git diff` showed no changes under `src` in the working tree, so I couldn't inspect the fix itself.

VERDICT: BROKEN — `*[foo*][]\n\n[foo*]: /u` gives `<p><em>[foo</em>][]</p>` instead of `<p>*<a href="/u">foo*</a></p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
