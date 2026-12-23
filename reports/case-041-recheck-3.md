# Report: case-041

Run: case-041-20261223083800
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
Reference labels containing runs of whitespace now match their definitions, and the repro prints `PASS: output is as expected`. The spec suite passes (1963 tests, 0 failed). I didn't read the unit-test result: the output filter I used printed nothing for it. I also didn't run lint or the type check.

**Cause:** `normalizeLabel` in `src/helpers.ts` trimmed and case-folded a label but didn't collapse internal whitespace. Two places in `src/Lexer.ts` use it to look up reference labels without collapsing first: `#maskSrc` and `linkInText`. For `[my  ref]` or a label with a newline in it, the lookup missed the `my ref` definition. The reference was therefore never masked, so the `*` in `*[foo*]` paired up as emphasis instead of being left as text before the link.

**Fix:** `normalizeLabel` now also does `.replace(/\s+/g, ' ')`, so every caller gets the same normalized key.

The fix works. I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, with no pipe. It exited 0 and the harness recorded it as a pass. That covers the unit tests I hadn't confirmed earlier. I still haven't run lint or the type check.

## Fix
Branch crew/case-041-20261223083800, commit 208b26069136e82b641cd66dc4b27e445011c4e0.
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

The fix handles the reported input, but I broke it with collapsed references. It gives the wrong output for `*[foo*][]` when `[foo*]` is defined.

Input:
```
*[foo*][]

[foo*]: /u
```
- **Actual output:** `<p><em>[foo</em>][]</p>`
- **Expected output (CommonMark):** `<p>*<a href="/u">foo*</a></p>`

The same input without the leading `*` works: `[foo*][]` gives a link. The shortcut form `*[foo*]` also works and gives `*<a>foo*</a>`. So the collapsed-reference form `[…][]` is the one the fix misses.

These variants all give the expected output:
- Full references, with a case-insensitive label match.
- `**`/`_` delimiters.
- Images (`![foo*][r]`).
- Nesting inside outer emphasis.
- `*foo*[r]`.
- Code spans before the link.
- Inline links.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: BROKEN — `*[foo*][]\n\n[foo*]: /u` and `*[foo*][]*\n\n[foo*]: /u`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 58 s.
