# Report: case-041

Run: case-041-20261223153917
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
The repro now passes, and the spec and unit tests still pass: 1963 spec tests and 223 unit tests, with no failures. I didn't run the lint, types or full `npm test` checks.

**Cause:** `normalizeLabel` in `src/helpers.ts` trimmed and case-folded a label but didn't collapse runs of whitespace. The `reflink` tokenizer and the definition parser did collapse them. The reflink masking in `Lexer.#maskSrc` and `linkInText` didn't. For `[foo*][my  ref]`, the mask looked up `my  ref`, with two spaces, found no definition and left the span unmasked. The `*` then paired up as emphasis before the reference link was tokenized.

**Fix:** `normalizeLabel` now collapses `\s+` to a single space, so every lookup uses the same key. I changed only `src/helpers.ts`.

## Fix
Branch crew/case-041-20261223153917, commit 79e03d21fcb51deb986e156c67fa9c46ed7c5d4e.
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

The fix doesn't hold. Collapsed reference links still fail.

I rebuilt with `npm run build:esbuild` and ran the reported input plus about 18 variants (`.crew/probe/p1.mjs`). The reported input now gives the expected output exactly. The variants below also come out right:
- full references: `*[foo*][ref]`, `_[foo_][ref]`, `**[foo**][ref]`
- `*[foo*]` with a `[foo*]` definition (shortcut reference)
- inline link `*[foo*](/uri)`
- image `*![foo*][ref]`
- nested emphasis `*[a *b*][r]`
- ordinary links such as `[*foo*][ref]`, `*[foo][ref]*` and `*a* [foo][bar] *b*`
- an undefined reference, `*[foo*][nope]`, which stays plain text as it should

One input gives the wrong output:

```
*[foo*][]

[foo*]: /uri
```
- **Got:** `<p><em>[foo</em>][]</p>`
- **Expected:** `<p>*<a href="/uri">foo*</a></p>`

The collapsed reference `[foo*][]` is not recognized as a link, so the `*` pairs up as emphasis across the bracket. I did not check whether this was already broken before the fix. `git diff` showed no changes under `src/`, so the fix may already be committed.

VERDICT: BROKEN — `*[foo*][]` with the definition `[foo*]: /uri`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 58 s.
