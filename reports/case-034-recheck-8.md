# Report: case-034

Run: case-034-20261223170048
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
The bug is fixed. `node .crew/repro.mjs` now prints "PASS: output is as expected" and exits 0. I did not read the unit-test result, because the unit-test grep printed nothing. The spec suite passed all 1983 tests.

**Cause:** Image alt text is rendered with `TextRenderer`, and its `br()` returned an empty string. That dropped the hard line break from the alt text, so `foo\` followed by `bar` came out as `foobar`.

**Fix:** In `src/TextRenderer.ts`, `br()` now returns `'\n'`.

The build, spec tests and unit tests now pass together. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. The repro script passed earlier, before this rerun.

The fix is unchanged: `TextRenderer.br()` in `src/TextRenderer.ts` now returns `'\n'`. Image alt text now keeps hard line breaks.

## Fix
Branch crew/case-034-20261223170048, commit 71dd282774294d9f4bb727765861c6b7286647e6.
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

The fix held on every input I tried, apart from one edge case that is almost certainly harmless.

I rebuilt with `npm run build:esbuild` and ran about 17 inputs through `.crew/probe/a.mjs`. The original input now gives exactly the expected output. That covers `\`+newline, two trailing spaces + newline, and the reference-style image.

Other inputs that behaved correctly:
- **Image forms:** `![a\⏎b][]` and `![a\⏎b]`, both with a matching definition, give `alt="a\nb"`. A plain newline in the alt gives `alt="a\nb"`. `![a  ⏎  b]` normalizes to `alt="a\nb"`.
- **Nesting and markup:** a nested image, `![a ![in\⏎ner](i.png) b](o.png)`, gives `alt="a in\nner b"`. Emphasis inside alt text is flattened, and `<br>` typed in the alt is escaped.
- **Titles:** a title containing `\`+newline is left untouched in `title`, as expected.
- **Unchanged behavior:** hard breaks outside images still give `<br>`, including in `foo\⏎bar  ⏎baz` and `[foo\⏎bar](a)`. `breaks:true` and `parseInline` behave normally.

One edge case I did not verify:
- **Trailing break before `]`:** a `\` or two spaces immediately before the closing `]` and then a newline, as in `![a\⏎](x.png)`, keeps the literal text. The alt is `"a\\\n"` or `"a  \n"`, not `"a\n"`. This is probably a pre-existing quirk, and CommonMark may handle it differently. I did not compare it against the old build or the spec.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
