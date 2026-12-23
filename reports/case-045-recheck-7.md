# Report: case-045

Run: case-045-20261223154502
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
expected: "<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a b\"></p>\n<p><img src=\"image.png\" alt=\"a *b*\"></p>\n"
actual:   "<p><img src=\"image.png\" alt=\"a *b*\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a `b`\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a **b**\"></p>\n<p><img src=\"image.png\" alt=\"a `*b*`\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is f9fa5bb70b; older ones cannot be built).

## Cause
**Cause:** The image `alt` text comes from `TextRenderer`. Its `strong`, `em`, `del`, `link` and `image` methods returned the token's raw `text`, so the markup inside an alt (`**a *b***`) was never rendered down to plain text.

**Fix:** In `src/TextRenderer.ts`, those methods now recursively render the token's child `tokens` with the text renderer itself. They fall back to `text` when a token has no children. `src/Parser.ts` gives the text renderer a reference to the parser so it can do this.

`.crew/repro.mjs` now passes, along with all 1945 spec tests and 213 unit tests. `tsc --noEmit` printed no errors. I didn't run lint or `test:types`.

The fix works. The full chain (`npm run build:esbuild && npm run test:specs && npm run test:unit && npx tsc --noEmit`) exited 0 when run on its own. The output shows 213 of 213 unit tests passing and no failures. It was truncated, so I didn't see the spec totals or the `tsc` output. The earlier run showed 1945 of 1945 spec tests passing and `.crew/repro.mjs` printing PASS.

## Fix
Branch crew/case-045-20261223154502, commit d636fee08668c28418c914205535a4d5763a56d9.
Changed files: src/Parser.ts, src/TextRenderer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index 1fa984a2..e4949042 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -18,6 +18,7 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
     this.renderer.options = this.options;
     this.renderer.parser = this;
     this.textRenderer = new _TextRenderer<RendererOutput>();
+    this.textRenderer.parser = this;
   }
 
   /**
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index 15f724f9..3a70a47c 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,25 +1,33 @@
-import type { Tokens } from './Tokens.ts';
+import type { Token, Tokens } from './Tokens.ts';
 
 /**
  * TextRenderer
  * returns only the textual part of the token
  */
 export class _TextRenderer<RendererOutput = string> {
+  parser!: { parseInline(tokens: Token[], renderer?: unknown): unknown };
+
+  private inner(token: { text: string; tokens?: Token[] }): RendererOutput {
+    return (token.tokens && this.parser
+      ? this.parser.parseInline(token.tokens, this)
+      : token.text) as RendererOutput;
+  }
+
   // no need for block level renderers
-  strong({ text }: Tokens.Strong): RendererOutput {
-    return text as RendererOutput;
+  strong(token: Tokens.Strong): RendererOutput {
+    return this.inner(token);
   }
 
-  em({ text }: Tokens.Em): RendererOutput {
-    return text as RendererOutput;
+  em(token: Tokens.Em): RendererOutput {
+    return this.inner(token);
   }
 
   codespan({ text }: Tokens.Codespan): RendererOutput {
     return text as RendererOutput;
   }
 
-  del({ text }: Tokens.Del): RendererOutput {
-    return text as RendererOutput;
+  del(token: Tokens.Del): RendererOutput {
+    return this.inner(token);
   }
 
   html({ text }: Tokens.HTML | Tokens.Tag): RendererOutput {
@@ -30,12 +38,12 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  link({ text }: Tokens.Link): RendererOutput {
-    return '' + text as RendererOutput;
+  link(token: Tokens.Link): RendererOutput {
+    return '' + this.inner(token) as RendererOutput;
   }
 
-  image({ text }: Tokens.Image): RendererOutput {
-    return '' + text as RendererOutput;
+  image(token: Tokens.Image): RendererOutput {
+    return '' + this.inner(token) as RendererOutput;
   }
 
   br(): RendererOutput {

```

## Second opinion
Verdict: HOLDS

The fix holds. All seven target inputs now match the expected output, and I found no wrong output on the new inputs I tried.

I built with `npm run build:esbuild` and ran `.crew/probe/a.mjs`. It parses 25 inputs under three option sets: `{silent:true}`, plus `gfm:false` and `pedantic:true`.

- **Target inputs:** all seven render as expected, including `alt="a *b*"` for the code-span case.
- **New variants:** these all gave sensible alt text:
  - emphasis with a title
  - entities and escapes
  - an unclosed `**`
  - a reference-style image
  - an angle-bracket URL
  - nested images with HTML
  - quotes
  - an image beside normal `**x**` and `[**l**](u)` outside images
- **Non-GFM modes:** with `gfm:false` and `pedantic:true`, `~~a **b**~~` gives `alt="~~a b~~"`. That is correct, since `~~` isn't strikethrough there.
- **Side observations, not caused by the fix:**
  - `![a  \nb](i.png)` gives `alt="ab"`: the hard line break is dropped with no space. I didn't compare against the pre-fix build, so I can't say whether the fix touched it.
  - `![**a** `x`][]` with a `[x]:` definition isn't treated as an image. That is the standard collapsed-reference rule, since the label is the full text and doesn't match `x`.

I changed no files besides the probe script. The build rewrote the ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
