# Report: case-045

Run: case-045-20261223095410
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
Image alt text now comes out as plain text, and `.crew/repro.mjs` exits 0.

**Cause:** `_TextRenderer` is what flattens image alt text. Its `strong`, `em`, `del`, `link` and `image` methods returned each token's raw `text`. Raw text still held markers like `**a *b***` or `[a **b**](url)`, so the markers leaked into the alt attribute. `_TextRenderer` had no access to the parser, so it couldn't render nested tokens.

**Fix:**
- In `src/Parser.ts`, the constructor now sets `textRenderer.parser = this`.
- In `src/TextRenderer.ts`, those five methods now render their child `tokens` through a `parser.parseInline(tokens, this)` helper. They fall back to the raw `text` when a token has no children.
- Code spans still return their literal text, so `` **a `*b*`** `` gives `a *b*`, as expected.

After a rebuild, the spec tests (1945) and unit tests (213) pass. `tsc --noEmit` and `eslint src` also pass. I didn't run the full `npm test`.

The full check chain now passes on the final code. The earlier failure was the `no-explicit-any` lint error in `src/TextRenderer.ts`, which I fixed by typing the parser as `_Parser<unknown, RendererOutput>`.

The chain was `tsc --noEmit`, `eslint src`, `build:esbuild`, `test:specs` and `test:unit`. Spec tests passed 1945 of 1945 and unit tests passed 213 of 213. `.crew/repro.mjs` exits 0. I didn't run the full `npm test`.

## Fix
Branch crew/case-045-20261223095410, commit 3df648e1d4512ce40c74fc33dc7b3b45dd029b3f.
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
index 15f724f9..e0fbda83 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,25 +1,32 @@
 import type { Tokens } from './Tokens.ts';
+import type { _Parser } from './Parser.ts';
 
 /**
  * TextRenderer
  * returns only the textual part of the token
  */
 export class _TextRenderer<RendererOutput = string> {
+  parser!: _Parser<unknown, RendererOutput>;
+
+  private inline(tokens: Tokens.Generic['tokens'], fallback: string): RendererOutput {
+    return (tokens && this.parser ? this.parser.parseInline(tokens, this) : fallback) as RendererOutput;
+  }
+
   // no need for block level renderers
-  strong({ text }: Tokens.Strong): RendererOutput {
-    return text as RendererOutput;
+  strong({ text, tokens }: Tokens.Strong): RendererOutput {
+    return this.inline(tokens, text);
   }
 
-  em({ text }: Tokens.Em): RendererOutput {
-    return text as RendererOutput;
+  em({ text, tokens }: Tokens.Em): RendererOutput {
+    return this.inline(tokens, text);
   }
 
   codespan({ text }: Tokens.Codespan): RendererOutput {
     return text as RendererOutput;
   }
 
-  del({ text }: Tokens.Del): RendererOutput {
-    return text as RendererOutput;
+  del({ text, tokens }: Tokens.Del): RendererOutput {
+    return this.inline(tokens, text);
   }
 
   html({ text }: Tokens.HTML | Tokens.Tag): RendererOutput {
@@ -30,12 +37,12 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  link({ text }: Tokens.Link): RendererOutput {
-    return '' + text as RendererOutput;
+  link({ text, tokens }: Tokens.Link): RendererOutput {
+    return this.inline(tokens, '' + text);
   }
 
-  image({ text }: Tokens.Image): RendererOutput {
-    return '' + text as RendererOutput;
+  image({ text, tokens }: Tokens.Image): RendererOutput {
+    return this.inline(tokens, '' + text);
   }
 
   br(): RendererOutput {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it with `npm run build:esbuild` and ran about 26 extra inputs under three option sets: `{silent:true}`, `gfm:false` and `pedantic:true`. The probe script is `.crew/probe/p.mjs`.

- **Reported input:** all 7 cases now give the expected output.
- **Variants that also pass:**
  - Alt text with mixed emphasis, strikethrough, nested links and nested images.
  - Reference-style images (`![**a**][r]`, `![a **b**][]` and `![**a**]`).
  - Escapes, entities and `<https://…>` autolinks inside alt text.
  - A linked image (`[![**a** b](i.png)](u)`).
  - An empty image (`![](i.png)`) and an unmatched `**`.
- **Existing tests:** `test:specs` and `test:unit` pass (1945 pass, 0 fail).
- **One oddity, not part of this bug:** a hard line break in alt text (`![a  \nb](i.png)`) gives `alt="ab"`, because `TextRenderer.br()` returns an empty string. It was like that before the fix.
- **`gfm:false` and `pedantic:true`:** `![~~a **b**~~](...)` gives `alt="~~a b~~"`. That is correct, since `~~` is not strikethrough in those modes.
- **`lib/` rebuilt:** the build rewrote the git-ignored files in `lib/`. I made no other changes to the folder.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 87 s.
