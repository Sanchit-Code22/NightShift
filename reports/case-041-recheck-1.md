# Report: case-041

Run: case-041-20261222233052
Outcome: **solved** (fixed on attempt 1)
Confidence: **80 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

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
The repro now prints PASS, and the spec and unit tests pass (1963 passing, 0 failing). I ran `node .crew/repro.mjs` directly, but the exit status the tool reported for the whole chained command was 1, so I haven't confirmed its exit code is 0. The sandbox also logged one refused launch-services lookup, which I didn't investigate. I didn't run lint, the type check or the umd/cjs tests.

**Cause:** `#maskSrc` in `src/Lexer.ts` hides reference links from the emphasis scanner so that `*` inside a link isn't read as emphasis. It checked whether a reference exists by normalizing the label, but it didn't collapse runs of whitespace first. For `[my  ref]` or a label broken across a line, it looked up `my  ref` instead of `my ref`, found no definition, and left the link unmasked. The emphasis rule then matched `*[foo*]` and produced `<em>`.

The tokenizer already collapses whitespace before its own lookup, which is why the link itself rendered correctly.

**Fix:** the mask lookup in `src/Lexer.ts` now collapses whitespace with `rules.other.multipleSpaceGlobal` before normalizing. It matches how the tokenizer resolves the label.

The bug is fixed. I ran `npm run build:esbuild && node .crew/repro.mjs && npm run test:specs && npm run test:unit` as one command. It exited 0, and the repro printed PASS. I did not run lint or the type check.

The earlier unit result of 1963 passing was from a command with a pipe, so it didn't count as a check. This run is the one that does.

**Fix:** the lookup in `src/Lexer.ts` now collapses whitespace first, the same way the tokenizer does.

## Fix
Branch crew/case-041-20261222233052, commit 781a5783164e6bcd855cb77ebdb882972af108b5.
Changed files: src/Lexer.ts
```diff
diff --git a/src/Lexer.ts b/src/Lexer.ts
index eda38679..0018cd59 100644
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -555,7 +555,7 @@ export class _Lexer<ParserOutput = string, RendererOutput = string> {
       const reflinkSearch = this.tokenizer.rules.inline.reflinkSearch;
       const maskReflink = (match0: string): string => {
         const refStart = match0.lastIndexOf('[');
-        if (!Object.hasOwn(this.tokens.links, normalizeLabel(match0.slice(refStart + 1, -1)))) {
+        if (!Object.hasOwn(this.tokens.links, normalizeLabel(match0.slice(refStart + 1, -1).replace(this.tokenizer.rules.other.multipleSpaceGlobal, ' ')))) {
           return match0;
         }
         // CommonMark: "Links may not contain other links, at any level of

```

## Second opinion
Verdict: HOLDS

The fix held for every input I tried. I found one wrong output, the collapsed reference `*[foo*][]`, but it looks like it was already wrong before the fix.

The fix is a one-line change in `src/Lexer.ts`. It collapses runs of whitespace in the reference label before looking it up.

- **Reported input:** it now produces exactly the expected output.
- **Other whitespace in the label:** tabs, a newline plus extra spaces, and mixed case with a different spacing in the definition all resolve to the link, as expected.
- **Undefined labels:** they still fall back to text without crashing.
- **Similar inputs:** these give the expected output:
  - `_` and `**` delimiters.
  - An image link (`*![foo*][ref]`).
  - A properly nested link (`*a [b *c*][ref] d*`).
  - An inline `(...)` link.
  - A shortcut reference (`*[foo*]` with a `[foo*]` definition).
  - Chained references.
- **Existing tests:** `npm run test:specs` passes with 1963 of 1963.

**Possible gap:** `*[foo*][]` with a `[foo*]: /u` definition gives `<em>[foo</em>][]`. CommonMark would make it a link, `*<a>foo*</a>`. I didn't build the commit before the fix to confirm, but the changed code only touches the full `[text][ref]` form, so this is probably pre-existing and outside the reported case.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The build rewrote the git-ignored files in `lib/`. I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
