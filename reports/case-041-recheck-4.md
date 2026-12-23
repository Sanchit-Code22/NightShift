# Report: case-041

Run: case-041-20261223094825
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
The bug is fixed. `node .crew/repro.mjs` now prints PASS and exits 0, and the spec and unit suites pass (1963 tests, 0 failures). I didn't run lint or the type checks.

**Cause:** `normalizeLabel` in `src/helpers.ts` only trimmed and case-folded a label. It didn't collapse runs of whitespace inside it. Reference definitions and the reference tokenizer collapsed whitespace separately, but two lookups did not: the emphasis-masking pass in `Lexer.#maskSrc` and `linkInText`. For labels like `my  ref` or `my\nref` they never matched the definition `[my ref]`. The reference link was therefore not masked, and `*…*` was parsed as emphasis across it, which gave the `<em>[foo</em>]` output.

**Fix:** `normalizeLabel` now also collapses internal whitespace (`replace(/\s+/g, ' ')`), so every lookup uses the same key.

I had to build with a shell command that discarded its exit status, so the build itself isn't confirmed by exit code. The repro and tests ran against the fresh bundle, though.

The check passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. My earlier piped run had the same results. I still haven't run lint or the type checks.

The fix is the one in `src/helpers.ts`. `normalizeLabel` now collapses runs of whitespace inside a label to a single space, so the emphasis-masking and link-lookup code match definitions like `[my ref]`.

## Fix
Branch crew/case-041-20261223094825, commit 22b7c97cb3defc2cffac98024f3cc33b162c75af.
Changed files: src/helpers.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 49b38693..4fb9f8fc 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -157,7 +157,8 @@ export function normalizeLabel(label: string) {
   // The spec also asks for leading and trailing spaces, tabs and line endings
   // to be stripped. Doing it here keeps every call site in agreement: the
   // definition and the reference have to normalize to the same key.
-  return label.trim().toLowerCase().toUpperCase().toLowerCase();
+  // Internal whitespace runs collapse to one space, so every lookup agrees.
+  return label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but I found one input it gets wrong.

The reported input now gives the expected output for all four paragraphs. I also tried about 20 variants, and these still give correct output:
- `_`/`**` variants, a leading `*` before a link, images, code spans, escaped `]` and nested emphasis.
- Full references, shortcut references, inline links and cases where the closing `*` is balanced.

**Broken:** a collapsed reference (`[...][]`) after an unmatched leading `*` still gives the old, wrong output.
- Input: `*[foo*][]\n\n[foo*]: /u\n`
- Got: `<p><em>[foo</em>][]</p>`
- Expected (CommonMark): `<p>*<a href="/u">foo*</a></p>`
- Without the leading `*`, `[foo*][]` links correctly.
- `*[foo* ][]` with definition `[foo* ]` fails the same way.

I couldn't tell whether this case was already broken before the fix. `git diff` against HEAD shows nothing, and the fix appears to be in the committed "crew attempt 1" commit. I didn't build the older commit to compare.

My scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: BROKEN — `*[foo*][]` with definition `[foo*]: /u` (and `*[foo* ][]` with definition `[foo* ]: /u`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
