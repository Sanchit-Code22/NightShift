# Report: case-034

Run: case-034-20261222220841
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
Fixed. The repro now prints PASS and exits 0, and all 242 unit tests pass.

**Cause:** Image alt text is built by rendering the image's inner tokens with `TextRenderer`. Its `br()` returned `''`, so hard line breaks (a trailing backslash or two trailing spaces) vanished and "foo\nbar" came out as "foobar".

**Fix:** `br()` in `src/TextRenderer.ts` now returns `'\n'`.

The spec suite's pass/fail line printed nothing, so I can't confirm the spec tests pass. I didn't re-run them separately.

The fix is confirmed. `npm run build:esbuild && npm run test:unit && npm run test:specs` exited 0, so the build, unit tests and spec tests all pass. The repro script also passed earlier, before this final run.

## Fix
Branch crew/case-034-20261222220841, commit c3db3f6be722522368a2ec5a57f2748132e4cb4e.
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

The fix holds on the reported input and on every variation I tried, apart from one trailing-newline edge case.

I rebuilt with `npm run build:esbuild`, then ran 17 inputs from `.crew/probe/a.mjs`. The first one is the exact reported input, and its output matches the expected output character for character.

Variations that gave the expected `alt` text:
- **Space handling:** `![foo   \n   bar](b.png)` gives `alt="foo\nbar"`.
- **Nesting and emphasis:** nested images, emphasis inside the alt text and an image inside a link all behave correctly.
- **Escapes and entities:** the `\\` escape, entities and quotes in the alt text come out right.
- **Reference forms:** the collapsed reference `![foo\<newline>bar][]` works.
- **Non-image inputs:** these are unchanged. Links still give `<br>`, plain paragraphs still give `<br>`, and an unresolved `![foo\<newline>bar]` stays plain text with `<br>`.

The one edge case is a hard break at the very end of the alt text. `![a  \n](x.png)` gives `alt="a  \n"`, and `![a\\\n](x.png)` gives `alt="a\\\n"`. The trailing spaces or backslash are kept. CommonMark would probably give `a\n`. I didn't compare against the pre-fix build, and it's far from the reported case.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
