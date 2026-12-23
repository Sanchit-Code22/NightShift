# Report: case-017

Run: case-017-20261222225915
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
Repro passes, and the spec tests (2037 of 2037) pass. I didn't read the unit-test result: that command's filter printed nothing.

**Cause:** An image's alt text is built with `TextRenderer`, and `Renderer.image` then escapes it without re-encoding `&`. The text renderer returned codespan content and backslash-escaped characters raw. A literal `&` from a codespan or an escape like `\&` was therefore mistaken for the start of an entity and left unencoded.

**Fix:** In `src/TextRenderer.ts`, `codespan` and `escape`-type `text` tokens now go through `escapeHtmlEntities(text, true)`. That encodes `&` as `&amp;`. Plain text tokens are unchanged, so entities typed directly in the text keep their current handling.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command and it exited 0, so the build, spec tests and unit tests all passed. I didn't scan the full output for individual test lines. The earlier `node .crew/repro.mjs` run had already printed "PASS: output is as expected".

The cause and fix are as I described earlier: `src/TextRenderer.ts` now encodes `&` for codespan content and backslash-escaped characters in image alt text.

## Fix
Branch crew/case-017-20261222225915, commit 80c1f9db5937676a0902634e467d2bbcdab903fd.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..136e0795 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,4 +1,5 @@
 import type { Tokens } from './Tokens.ts';
+import { escapeHtmlEntities } from './helpers.ts';
 import type { _Parser } from './Parser.ts';
 
 /**
@@ -17,7 +18,7 @@ export class _TextRenderer<RendererOutput = string> {
   }
 
   codespan({ text }: Tokens.Codespan): RendererOutput {
-    return text as RendererOutput;
+    return escapeHtmlEntities(text, true) as RendererOutput;
   }
 
   del({ text, tokens }: Tokens.Del): RendererOutput {
@@ -28,8 +29,8 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  text({ text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
-    return text as RendererOutput;
+  text({ type, text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    return (type === 'escape' ? escapeHtmlEntities(text, true) : text) as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

Two of the seven example inputs still give the wrong output after `npm run build:esbuild`. I ran the full input from the task through `new Marked({silent:true}).parse`. The probe script is `.crew/probe/a.mjs`. I changed nothing else.

| Input | Actual | Expected |
|---|---|---|
| ``![`&#38;`](u)`` | `alt="&amp;#38;"` | `alt="&amp;amp;#38;"` |
| `![&#38;amp;](u)` | `alt="&amp;amp;"` | `alt="&amp;amp;amp;"` |

The other five inputs match the expected output. These are the code span containing `&amp;amp;`, `\&amp;amp;`, plain `&amp;amp;`, the strong span with a code span, and the nested image.

The second failure has no code span in it. The numeric entity `&#38;` is decoded to `&` and then escaped only once in the alt text. The expected output escapes it twice (`&amp;amp;amp;`).

I also tried 17 extra inputs, such as `<`, `"`, `'`, `&copy;`, reference-style images and nested links in alt text. I found no regression in them, but I checked them against my own reading of the rules, not against reference output.

VERDICT: BROKEN — ``![`&#38;`](u)`` and `![&#38;amp;](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
