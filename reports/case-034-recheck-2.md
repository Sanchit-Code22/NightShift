# Report: case-034

Run: case-034-20261223071537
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
**Cause:** `TextRenderer.br()` in `src/TextRenderer.ts` returned `''`. Image alt text is rendered through `TextRenderer`, so hard line breaks (`\` or two trailing spaces before the newline) were dropped, giving `alt="foobar"`.

**Fix:** `br()` now returns `'\n'`, which gives `alt="foo\nbar"` as expected.

`.crew/repro.mjs` now prints PASS and exits 0. The spec suite (1983 tests) and the unit tests (242) all pass. I didn't run lint, type checks or the other `npm test` steps.

## Fix
Branch crew/case-034-20261223071537, commit 0d3e38af53acba8657844a2b5a0027168226403d.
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

The fix produces the expected output for the reported input, character for character. I found no regressions in the new cases.

I rebuilt with `npm run build:esbuild` and ran the probe script `.crew/probe/a.mjs`. It ran 15 inputs under three option sets: `{renderExact:true,silent:true}`, `{breaks:true}` and `{gfm:false}`. The results were the same under all three.

The reported input gives:

```
<p><img src="a.png" alt="foo
bar"></p>
<p><img src="b.png" alt="foo
bar"></p>
<p><img src="c.png" alt="foo
bar"></p>
```

Other inputs I tried:
- **Emphasis and code spans inside alt text:** `![a *b*\` newline `c](x.png)` and `![a \`c\`  ` newline `d](x.png "t")` both give a newline in `alt`, with the title kept.
- **Plain newline and indentation:** `![foo` newline `bar](a.png)` and `![foo  ` newline `  bar](a.png)` both give `alt="foo\nbar"`.
- **Reference styles:** the shortcut `![foo\` newline `bar]` and the collapsed `![a\` newline `b][]` both resolve correctly.
- **Nested image:** `![![a\` newline `b](i.png)](o.png)` gives `alt="a\nb"`.
- **Links still use `<br>`:** `[foo\` newline `bar](a.png)` and `[foo  ` newline `bar](a.png)` both give `foo<br>bar`.
- **Outside an image:** `foo\` newline `bar  ` newline `baz` still gives `<br>` for both break styles. `![a\` newline `b](x.png)\` newline `z` keeps the clean alt and a `<br>` after the image.
- **Trailing break before `]`:** `![a  ` newline `](x.png)` and `![a\` newline `](x.png)` leave the trailing `  ` or `\` in `alt`. No other break follows, so this is arguably correct and not something I count against the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 39 s.
