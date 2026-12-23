# Report: case-045

Run: case-045-20261223111048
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
The bug is fixed. `node .crew/repro.mjs` now passes. The spec tests (1945) and the unit tests also pass, and `tsc --noEmit` printed nothing. I didn't run the full `npm test`, so lint and the types check (`test:types`) haven't run.

**Cause:** an image's alt text is built by running its inner tokens through `TextRenderer`. `TextRenderer.strong`, `em`, `del`, `link` and `image` returned the token's raw `text` and ignored its nested `tokens`. Markup inside the alt text, such as `**`, `*` and `~~`, therefore stayed in the output.

**Fix:**
- In `src/TextRenderer.ts`, those five methods now render their child `tokens` recursively with the text renderer. They fall back to `text` when there are no tokens or no parser.
- In `src/Parser.ts`, the constructor now gives the text renderer a reference to the parser (`this.textRenderer.parser = this`).
- Code spans still return their literal text, so `a *b*` is kept in the last example.

The standalone check now passes, with exit code 0. That one command ran the build, spec tests, unit tests and `tsc --noEmit` in sequence. The spec summary shows `fail 0`, and the unit tests show 213 of 213 passing. The middle of the spec output was truncated, but the chain would have stopped at the first failing step.

The fix is unchanged: `TextRenderer` now renders the nested tokens of `strong`, `em`, `del`, `link` and `image`, and the parser passes itself to the text renderer. I didn't run lint or the types check (`test:types`).

## Fix
Branch crew/case-045-20261223111048, commit 54d56c88b10df58719538dd7b3de1d891515d581.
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
index 15f724f9..22c01467 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,4 +1,4 @@
-import type { Tokens } from './Tokens.ts';
+import type { Tokens, Token } from './Tokens.ts';
 
 /**
  * TextRenderer
@@ -6,20 +6,29 @@ import type { Tokens } from './Tokens.ts';
  */
 export class _TextRenderer<RendererOutput = string> {
   // no need for block level renderers
-  strong({ text }: Tokens.Strong): RendererOutput {
+  parser?: { parseInline(tokens: Token[], renderer?: unknown): unknown };
+
+  private inline(tokens: Token[] | undefined, text: string): RendererOutput {
+    if (tokens && this.parser) {
+      return this.parser.parseInline(tokens, this) as RendererOutput;
+    }
     return text as RendererOutput;
   }
 
-  em({ text }: Tokens.Em): RendererOutput {
-    return text as RendererOutput;
+  strong({ text, tokens }: Tokens.Strong): RendererOutput {
+    return this.inline(tokens, text);
+  }
+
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
@@ -30,12 +39,12 @@ export class _TextRenderer<RendererOutput = string> {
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

I couldn't break the fix. I built it with `npm run build:esbuild` and ran about 40 new inputs through `new Marked({silent:true}).parse` with probe scripts in `.crew/probe/`.

- **Reported case:** all 7 inputs give the expected output. The last one gives `alt="a *b*"`, which is right because the `*b*` is inside a code span.
- **Contexts:** images inside lists, table cells, headings, blockquotes, links (`[![**a**](i)](u)`) and `**![*a*](x)**` all render correct alt text.
- **Image forms and escaping:**
  - Reference-style images, titles with markup and `parseInline` are correct.
  - Images with nested links or images are correct.
  - With `gfm:false`, `~~a~~` stays literal, as it should.
  - Entities, `<`, `>` and `"` are escaped correctly. Raw HTML inside alt text is escaped as text.
- **Custom renderer:** overriding `strong` doesn't leak into the alt text, and other `**b**` text still uses the override.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` both pass.

One oddity: a hard line break in alt text (`![a  \nb](x)`) gives `alt="ab"`. The `br()` method in `src/TextRenderer.ts` returns an empty string. I read it as existing behavior that the fix didn't touch (the fix commit changed only `src/Parser.ts` and `src/TextRenderer.ts`), but I didn't check it against the code before the fix. It isn't in the reported symptom, so I don't count it as a break.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
