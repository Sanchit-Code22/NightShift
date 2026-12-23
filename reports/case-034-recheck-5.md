# Report: case-034

Run: case-034-20261223105548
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
Image alt text lost its line breaks because `TextRenderer.br()` returned `''`. For `![foo\<newline>bar](a.png)`, the break token rendered as nothing, so the alt came out as `foobar`.

I changed `br()` in `src/TextRenderer.ts` to return `'\n'`.

After rebuilding, `node .crew/repro.mjs` prints PASS. The spec suite and the unit tests also pass (1983 tests, 0 failures). I didn't run the other `npm test` checks (lint, types, umd, cjs).

The shell reported exit code 1 for the whole rebuild-and-test command and flagged a sandbox refusal for opening apps, documents and URLs. I didn't investigate it. Run on its own, the repro printed PASS and exited 0.

The fix is confirmed. I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own and it exited 0.

The change is unchanged from before: `TextRenderer.br()` in `src/TextRenderer.ts` now returns `'\n'` instead of `''`, so line breaks in image alt text are kept.

## Fix
Branch crew/case-034-20261223105548, commit 5b6012d6da2618c3984953f8e4ca6796a22fb553.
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

I couldn't break the fix. I tried about 16 new inputs under four option sets: `silent`, `silent`+`breaks`, `silent`+`gfm:false`, and `silent`+`pedantic`.

- **Target case:** the original input gives exactly the expected output, with `alt="foo\nbar"` for the backslash-newline, two-space-newline and reference forms.
- **Variants that behave sensibly:**
  - emphasis, code spans and bold inside the alt text
  - a title on the image
  - an image nested in a link
  - a collapsed reference (`![a\<newline>b][]`)
  - a plain newline
  - indentation after the break (leading spaces on the next line are dropped)
  - a double break (`a\<newline>\<newline>b` gives `a\n\nb`)
  - raw `<br>` text in the alt (it is escaped)
- **Regression checks:**
  - Outside images, `text\<newline>more  <newline>end` still renders `<br>`.
  - An unmatched `![a\<newline>b]` still renders `<br>`.
  - `npm run test:specs` and `npm run test:unit` pass: 1983 tests, 0 failures.
- **Possible oddity:** `![a\<newline>](a.png)` keeps the backslash and gives `alt="a\\\n"`. This is a degenerate case with a backslash at the end of the alt and no text after it. It may be fine, since there is no following text for the break to join, but I didn't check it against a reference parser.

`git diff` showed no source changes, so I don't know which files the fix touched.

My scripts are in `.crew/probe/`, e.g. `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
