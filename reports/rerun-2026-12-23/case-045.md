# Report: case-045

Run: case-045-20261222222136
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
**Cause:** `TextRenderer` returned the raw `text` of strong, em and del tokens, and of links and images. That text still contains the Markdown markers (`**a *b***` gave `a *b*`). Image alt text is built with this renderer, so the markers leaked into `alt`.

**Fix:**
- `src/TextRenderer.ts`: strong, em, del, link and image now render their child `tokens` through the text renderer. They fall back to `text` when there are no tokens or no parser. Codespan is unchanged, so `**a `*b*`**` still gives `a *b*`.
- `src/Parser.ts`: the parser now sets `textRenderer.parser = this`, so the text renderer can call `parseInline`.

**Checks:**
- `.crew/repro.mjs` passes.
- The spec suite and all 1945 unit tests pass.
- Lint is clean.
- `npm run test:types` fails with TS7006/TS7016 errors in `test/types/marked.ts`, because `lib/marked.esm.js` has no declaration file after `build:esbuild`. I didn't run the full build that would generate it, so that check is unrun.

The full check now passes. `npm run test:types` failed earlier because `build:esbuild` doesn't generate `lib/marked.d.ts`. After `npm run build`, `test:types` passes.

I reran `build:esbuild`, the repro, `test:specs`, `test:unit` and `lint` after the last edit, and all passed. The build outputs in `lib/` and `man/` aren't tracked, so only `src/Parser.ts` and `src/TextRenderer.ts` show as changed.

## Fix
Branch crew/case-045-20261222222136, commit f18adb94401172ad029713d1e21b6a441502f692.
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
index 15f724f9..2e093080 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,4 +1,4 @@
-import type { Tokens } from './Tokens.ts';
+import type { Token, Tokens } from './Tokens.ts';
 
 /**
  * TextRenderer
@@ -6,20 +6,29 @@ import type { Tokens } from './Tokens.ts';
  */
 export class _TextRenderer<RendererOutput = string> {
   // no need for block level renderers
-  strong({ text }: Tokens.Strong): RendererOutput {
+  parser?: { parseInline(tokens: Token[], renderer?: _TextRenderer<RendererOutput>): unknown }; // set by the parser
+
+  private inner(tokens: Token[] | undefined, text: string): RendererOutput {
+    if (tokens && this.parser) {
+      return this.parser.parseInline(tokens, this) as RendererOutput;
+    }
     return text as RendererOutput;
   }
 
-  em({ text }: Tokens.Em): RendererOutput {
-    return text as RendererOutput;
+  strong({ text, tokens }: Tokens.Strong): RendererOutput {
+    return this.inner(tokens, text);
+  }
+
+  em({ text, tokens }: Tokens.Em): RendererOutput {
+    return this.inner(tokens, text);
   }
 
   codespan({ text }: Tokens.Codespan): RendererOutput {
     return text as RendererOutput;
   }
 
-  del({ text }: Tokens.Del): RendererOutput {
-    return text as RendererOutput;
+  del({ text, tokens }: Tokens.Del): RendererOutput {
+    return this.inner(tokens, text);
   }
 
   html({ text }: Tokens.HTML | Tokens.Tag): RendererOutput {
@@ -30,12 +39,12 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  link({ text }: Tokens.Link): RendererOutput {
-    return '' + text as RendererOutput;
+  link({ text, tokens }: Tokens.Link): RendererOutput {
+    return this.inner(tokens, '' + text);
   }
 
-  image({ text }: Tokens.Image): RendererOutput {
-    return '' + text as RendererOutput;
+  image({ text, tokens }: Tokens.Image): RendererOutput {
+    return this.inner(tokens, '' + text);
   }
 
   br(): RendererOutput {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The seven reported inputs now produce the expected output exactly, including `alt="a *b*"` for the last one.

- **Variants of the reported inputs:** `gfm:false` and `breaks:true` behave correctly. With `gfm:false`, `~~a b~~` stays literal in the alt text, which is correct because strikethrough is off.
- **Nesting and references:** nested emphasis, code spans and links inside alt text all flatten correctly. So do reference-style images (`![**a**][r]`, `![*a*]` with a `[*a*]:` definition) and an image inside a link.
- **Escaping:** `&`, `<`, `>`, quotes, entities, `<b>` tags and `\*` escapes are escaped once, with no double-escaping.
- **Cases that must not change:** a title like `"**t**"` stays literal, and unmatched `**` stays literal in the alt. Images and emphasis in lists, tables and headings still render as before. A very long run of `*a ` and a deeply nested `[[[…` ran without errors or slowdown.
- **API use:** custom `renderer.strong` overrides, a standalone `TextRenderer` with no parser set, `Parser.parse(Lexer.lex(...))` and `marked.parseInline` all behave correctly.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` pass (1945 of 1945 unit tests).

One oddity, which I believe predates the fix but did not confirm against the old build: a hard line break inside alt text is dropped, so `![a  \nb](i.png)` gives `alt="ab"`. With `breaks:true`, a soft newline does the same, so `![a\nb **c**]` gives `alt="ab c"`. This is outside the reported cases.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The build rewrote the git-ignored files in `lib/`, and I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 92 s.
