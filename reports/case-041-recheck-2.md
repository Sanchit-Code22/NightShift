# Report: case-041

Run: case-041-20261223072508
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
The bug is fixed. `node .crew/repro.mjs` now prints PASS and exits 0, and the unit tests (223) and spec tests (1963) all pass. I didn't run lint or the type check.

**Cause:** `Lexer.#maskSrc` hides reference links from the emphasis scan so `*` or `_` inside a link can't pair with delimiters outside it. It looks each label up in `tokens.links` with `normalizeLabel`, which didn't collapse runs of whitespace. A reference like `[my  ref]` (two spaces) or `[my\nref]` therefore missed the definition `my ref`, so it wasn't masked. The `*` characters were then matched into `<em>`. The tokenizer collapsed whitespace itself before the lookup, so the link still rendered. That is why the output was wrong only for emphasis.

**Fix:** in `src/helpers.ts`, `normalizeLabel` now collapses `\s+` to a single space before lowercasing. The masking, the link-in-text check and the tokenizer all use the same normalized key now.

## Fix
Branch crew/case-041-20261223072508, commit cffbf9418b92bdb48720b53c1680382fda6d9bea.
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

The fix handles the reported input, but a close variant still gives the wrong output.

I built with `npm run build:esbuild` and ran 16 inputs through `new Marked({silent:true}).parse(...)`. The reported input now gives the expected output. The scripts are in `.crew/probe/`.

**Broken: the collapsed reference form `[foo*][]`.**
- Input: `*[foo*][]\n\n[foo*]: /u\n`
- Got: `<p><em>[foo</em>][]</p>`
- Expected (CommonMark): `<p>*<a href="/u">foo*</a></p>`

The shortcut form `*[foo*]` and the full form `*[foo*][ref]` both come out right, so only the collapsed form is wrong. I did not check whether this was already wrong before the fix, because I can't change files.

**Held:**
- Inputs with `_`, `**` and `~~` before the link: `_[foo_][bar]`, `**[foo**][bar]`, `~~[a~~][r]`.
- Emphasis outside the link, or fully inside it: `*[foo]*[bar]`, `*foo [bar][ref]* baz`, `[*foo*][ref]`, `*[foo][ref]*`.
- The nested case `*a **[b*][r]** c*`.
- An image reference followed by emphasis: `![*a*][r] *x*`.
- Inline links: `*[foo*](/uri)`.
- The reversed placement `[a *b][r] c*`, and `*[a][r*]`.

VERDICT: BROKEN — `*[foo*][]` with `[foo*]: /u` renders `<p><em>[foo</em>][]</p>` instead of `<p>*<a href="/u">foo*</a></p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 53 s.
