# Report: case-041

Run: case-041-20261222190414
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
The bug was in `normalizeLabel` in `src/helpers.ts`, and I fixed it there. The repro now passes, and all 1963 unit tests pass. For the spec tests I only looked at the last 8 lines of output, so I can't confirm from the output that they all passed.

**Cause:** `normalizeLabel` trimmed and case-folded a label but left runs of whitespace inside it alone. A reference like `[my  ref]` or `[my\nref]` therefore didn't match the definition `[my ref]`. The definition code collapsed whitespace itself, but the lookups in the lexer did not. Because the lexer's reflink masking found no match, `*` was parsed as emphasis instead of being hidden inside the link.

**Fix:** `normalizeLabel` now collapses `\s+` to a single space before case-folding. Every call site, including `Lexer.linkInText` and `#maskSrc`, now agrees with how definitions are keyed.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0.

The earlier repro run also printed "PASS: output is as expected".

## Fix
Branch crew/case-041-20261222190414, commit a6193e485923a9a35e9d0b4566de547ffffd1228.
Changed files: src/helpers.ts
```diff
diff --git a/src/helpers.ts b/src/helpers.ts
index 49b38693..76cc2f4e 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -157,7 +157,8 @@ export function normalizeLabel(label: string) {
   // The spec also asks for leading and trailing spaces, tabs and line endings
   // to be stripped. Doing it here keeps every call site in agreement: the
   // definition and the reference have to normalize to the same key.
-  return label.trim().toLowerCase().toUpperCase().toLowerCase();
+  // Internal whitespace runs collapse to a single space.
+  return label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase().toLowerCase();
 }
 
 export function findClosingBracket(str: string, b: string) {

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but a close variant still gives the wrong output.

The reported input now produces the expected HTML for all four paragraphs.

Variants I tried that came out correct:
- `*[foo*][ref]`
- `*[foo*](/u)`
- `*[foo*]` with `[foo*]` defined
- `**[foo**][ref]`
- `_[foo_][ref]`
- `*![foo*][ref]`
- `*a [foo*][ref] b*`
- `[*foo*][ref]`
- `*[foo][]*`
- `[foo*][]`
- the `*[a][b*]` case

**Broken input:** `*[foo*][]` with `[foo*]: /u` defined.
- It gives `<p><em>[foo</em>][]</p>`.
- CommonMark expects `<p>*<a href="/u">foo*</a></p>`.
- The collapsed-reference form `[]` is not covered by the fix. The same link without the leading `*` (`[foo*][]`), and the shortcut form `*[foo*]`, both work.

I didn't check whether this case was already wrong before the fix. The fix is committed in `a6193e48` and the worktree is clean, so there was no diff to compare. Whether this counts against the fix depends on whether the collapsed form is in scope.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: BROKEN — `*[foo*][]\n\n[foo*]: /u\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
