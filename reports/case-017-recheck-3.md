# Report: case-017

Run: case-017-20261223080322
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
expected: "<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;#38;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"a &amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n"
actual:   "<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&#38;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"a &amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is bcdaf6a328; older ones cannot be built).

## Cause
Fixed. `.crew/repro.mjs` now passes, and the unit tests (260) and spec tests (2037) all pass. I didn't run lint or the type check.

**Cause:** `TextRenderer` builds the plain-text image alt. It returned code spans and backslash-escaped characters as raw text. `Renderer.image` then escaped the alt without re-encoding `&`, so a literal `&amp;` was read as an existing entity and came out as `&amp;` instead of `&amp;amp;`.

**Fix:** In `src/TextRenderer.ts`, `codespan` and escape tokens now go through `escapeHtmlEntities(text, true)`, which fully encodes `&`. Ordinary text tokens are unchanged, so entities already in the source stay as they were.

The input in the task text was HTML-escaped, so `&amp;amp;` there was really `&amp;`. I took the real input and expected output from `.crew/repro.mjs` and its `case.json`.

I re-ran `npm run build:esbuild && npm run test:unit && npm run test:specs` as one command. It exited 0 with no failures, so the fix holds. The earlier run showed 260 unit tests and 2037 spec tests passing. I didn't run lint or the type check.

## Fix
Branch crew/case-017-20261223080322, commit 86b3657850671eb6b3f5e6965140dfc3d7f66ddb.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..991113df 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,3 +1,4 @@
+import { escapeHtmlEntities } from './helpers.ts';
 import type { Tokens } from './Tokens.ts';
 import type { _Parser } from './Parser.ts';
 
@@ -17,7 +18,7 @@ export class _TextRenderer<RendererOutput = string> {
   }
 
   codespan({ text }: Tokens.Codespan): RendererOutput {
-    return text as RendererOutput;
+    return escapeHtmlEntities(text, true) as RendererOutput;
   }
 
   del({ text, tokens }: Tokens.Del): RendererOutput {
@@ -28,8 +29,12 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  text({ text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
-    return text as RendererOutput;
+  text(token: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    // an escaped character is literal, so a leading `&` must not start a reference
+    if (token.type === 'escape') {
+      return escapeHtmlEntities(token.text, true) as RendererOutput;
+    }
+    return token.text as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

The fix does not hold: one of the seven inputs gives output that differs from the expected output.

I rebuilt with `npm run build:esbuild` and ran 22 inputs through `.crew/probe/a.mjs`. These are the seven from the task plus 15 new ones, with options `{"renderExact":true,"silent":true}`.

**Wrong output:** `![`&#38;`](u)`
- Expected: `<p><img src="u" alt="&amp;amp;#38;"></p>`
- Got: `<p><img src="u" alt="&amp;#38;"></p>`

The other six task inputs match the expected output exactly.

The extra inputs I tried were codespans with `<`, `&` and quotes, reference-style images, nested images, a title attribute, link and plain code spans, and entities such as `&copy;`. None of them showed a regression. The expected output doesn't cover them, so I could only look for crashes and unexpected escaping, and found neither.

VERDICT: BROKEN — input `![`&#38;`](u)` (alt should be `&amp;amp;#38;`, got `&amp;#38;`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 102 s.
