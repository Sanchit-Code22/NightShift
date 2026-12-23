# Report: case-034

Run: case-034-20261223153114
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
expected: "<p><img src=\"a.png\" alt=\"foo\nbar\"></p>\n<p><img src=\"b.png\" alt=\"foo\nbar\"></p>\n<p><img src=\"c.png\" alt=\"foo\nbar\"></p>\n"
actual:   "<p><img src=\"a.png\" alt=\"foobar\"></p>\n<p><img src=\"b.png\" alt=\"foobar\"></p>\n<p><img src=\"c.png\" alt=\"foobar\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 16209f52c1; older ones cannot be built).

## Cause
**Cause:** `TextRenderer.br()` in `src/TextRenderer.ts` returned an empty string. Image alt text is built from the plain-text rendering of the inline tokens. A hard line break inside `![...]` therefore vanished, giving `alt="foobar"`.

**Fix:** `br()` now returns `'\n'`, so the break survives in the alt text.

`.crew/repro.mjs` now prints PASS and exits 0, the spec suite passes (1983 tests), and the unit tests pass (242). I didn't run the other checks, such as lint, types and the full `npm test`.

## Fix
Branch crew/case-034-20261223153114, commit c3ef0ccae6a7eb5804485dba1d3a95f434bf33f8.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index 7ba508c9..c0aa8fd4 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -41,7 +41,7 @@ export class _TextRenderer<RendererOutput = string> {
   }
 
   br(): RendererOutput {
-    return '' as RendererOutput;
+    return '\n' as RendererOutput;
   }
 
   checkbox({ raw }: Tokens.Checkbox): RendererOutput {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

The fix is one line in `src/TextRenderer.ts`: `br()` now returns `'\n'` instead of `''`. I rebuilt with `npm run build:esbuild`. The reported input now produces the expected output exactly, with `alt="foo\nbar"` for all three images (backslash break, two-space break and reference-style).

I ran 14 other inputs through `.crew/probe/a.mjs`:
- **Emphasis and code in alt text** (`![a *b*\<newline>c]`, `![a \`c\`  <newline>d]`): the alt text keeps the line break and drops the markup. The first gives `a b\nc`.
- **A bare newline in the alt:** it is still kept as `\n`.
- **Nested images:** the outer alt takes the inner alt text with the break (`in\nner`).
- **Reference images with a break in the label:** `![foo\<newline>bar]` with a matching `[foo\<newline>bar]: c.png` definition gives `foo\nbar`.
- **HTML and escaping in alt text:** `<br>`, `&` and `"` are escaped correctly and the break survives.
- **List items:** images inside a list item behave the same.
- **Links and plain paragraphs:** `[l\<newline>m](u)`, `a\<newline>b` and `a  <newline>b` still render `<br>`, so nothing outside image alt text changed.
- **Trailing break:** `![a\<newline>](x)` gives `alt="a\\\n"`, and `![a  <newline>](x)` gives `alt="a  \n"`. In both the break is trailing, not an inline break, so the text is left as written. This is consistent with how marked treats a break at the end of a block.

`npm run test:unit` passed (242 tests, 0 failures). `npm run test:specs` exited 0, and I didn't read its counts. The run output also showed one OS sandbox refusal on a launch-services lookup, which didn't affect either result.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
