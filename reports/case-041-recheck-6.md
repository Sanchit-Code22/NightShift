# Report: case-041

Run: case-041-20261223140537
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
The repro now passes (exit 0), the spec suite passes 1963 of 1963, and I didn't capture a count from the unit-test run.

**Cause:** `Lexer.#maskSrc` and `Lexer.linkInText` match reference labels using `normalizeLabel()`, which didn't collapse runs of whitespace. `Tokenizer.reflink` does collapse them, and so does the definition lookup. For `[foo*][my  ref]`, the lexer therefore didn't see `my  ref` as a defined reference. It left the `*` unmasked, and `*[foo*]` was parsed as emphasis before the link could form.

**Fix:** In `src/helpers.ts`, `normalizeLabel` now also does `.replace(/\s+/g, ' ')`. Every caller now agrees on the key.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` run as one command exited 0. The spec and unit suites pass, and `node .crew/repro.mjs` exited 0 earlier with "PASS: output is as expected".

**Cause:** `normalizeLabel` in `src/helpers.ts` didn't collapse runs of whitespace. The lexer's reference-masking step (`#maskSrc`) and `linkInText` use it to look up reference labels. For `[foo*][my  ref]` it therefore didn't find the definition `my ref`, so the `*` stayed unmasked and was parsed as emphasis before the link could form. `Tokenizer.reflink` already collapsed whitespace, which is why the link itself rendered.

**Fix:** `normalizeLabel` now also does `.replace(/\s+/g, ' ')`, so every caller looks labels up the same way.

## Fix
Branch crew/case-041-20261223140537, commit 235327799ae82b7343f9430fd0283779b637ef2d.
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

I could break the fix with a collapsed reference link, `*[foo*][]`.

The reported input now gives the expected output. I also ran 20 related inputs, and all of them matched CommonMark except the collapsed-reference case. The inputs covered shortcut and full references, `**` and `_`, images, case and whitespace variants, undefined references, and `*[a][r]*`.

**Failing input**
```
*[foo*][]

[foo*]: /uri
```
- **Actual:** `<p><em>[foo</em>][]</p>`
- **Expected:** `<p>*<a href="/uri">foo*</a></p>`

The same fault shows with a trailing star, `*[foo*][]*`, which gives `<p><em>[foo</em>][]*</p>`.

The plain `[foo*][]` and `*[foo][]` both work. Only a collapsed reference with an unmatched `*` inside the label and a leading `*` fails.

This case is outside the reported input. It is the same bug class as the symptom, and the fix doesn't cover it.

I found no changes under `src/` in `git status` or the diff, so I could not tell what the fix touched. My scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: BROKEN — `*[foo*][]\n\n[foo*]: /uri` and `*[foo*][]*\n\n[foo*]: /uri`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
