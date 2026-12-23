# Report: case-017

Run: case-017-20261222181547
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
expected: "<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;#38;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"a &amp;amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n"
actual:   "<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&#38;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;amp;\"></p>\n<p><img src=\"u\" alt=\"a &amp;\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is bcdaf6a328; older ones cannot be built).

## Cause
The image alt text bug is fixed, and the full check that was reported as failing now passes (exit 0).

**Cause:** image alt text was escaped in a way that leaves existing references like `&amp;` alone. Code span content and backslash-escaped characters are literal, so their `&` should have been encoded.

**Fix:** I added an internal `_AltTextRenderer` in `src/TextRenderer.ts` that encodes code spans, escaped characters and `<...>` autolinks. `src/Parser.ts` creates it and `src/Renderer.ts` uses it for alt text. The public `TextRenderer` output is unchanged.

**Checks:**
- **Earlier failure:** `test:types` failed because the fast `build:esbuild` doesn't generate type declaration files. After one full `npm run build`, they exist and the same command passes. I changed no code for this. On a clean checkout, run `npm run build` before `test:types`.
- **Now passing:** the fast build, spec, unit, UMD, CJS, type and lint steps all pass.
- **Repro:** `node .crew/repro.mjs` passed after the fix.

No test files were changed.

## Fix
Branch crew/case-017-20261222181547, commit 782fd4426390d324a20789ef5487bae10acf1982.
Changed files: src/Parser.ts, src/Renderer.ts, src/TextRenderer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index d103d992..73792ddd 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -1,5 +1,5 @@
 import { _Renderer } from './Renderer.ts';
-import { _TextRenderer } from './TextRenderer.ts';
+import { _TextRenderer, _AltTextRenderer } from './TextRenderer.ts';
 import { _defaults } from './defaults.ts';
 import type { MarkedToken, Token, Tokens } from './Tokens.ts';
 import type { MarkedOptions } from './MarkedOptions.ts';
@@ -11,6 +11,7 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
   options: MarkedOptions<ParserOutput, RendererOutput>;
   renderer: _Renderer<ParserOutput, RendererOutput>;
   textRenderer: _TextRenderer<RendererOutput>;
+  altTextRenderer: _AltTextRenderer<RendererOutput>;
   constructor(options?: MarkedOptions<ParserOutput, RendererOutput>) {
     this.options = options || _defaults;
     this.options.renderer = this.options.renderer || new _Renderer<ParserOutput, RendererOutput>();
@@ -19,6 +20,8 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
     this.renderer.parser = this;
     this.textRenderer = new _TextRenderer<RendererOutput>();
     this.textRenderer.parser = this;
+    this.altTextRenderer = new _AltTextRenderer<RendererOutput>();
+    this.altTextRenderer.parser = this;
   }
 
   /**
diff --git a/src/Renderer.ts b/src/Renderer.ts
index fe617ace..9b169262 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -179,7 +179,7 @@ export class _Renderer<ParserOutput = string, RendererOutput = string> {
 
   image({ href, title, text, tokens }: Tokens.Image): RendererOutput {
     if (tokens) {
-      text = this.parser.parseInline(tokens, this.parser.textRenderer) as string;
+      text = this.parser.parseInline(tokens, this.parser.altTextRenderer) as string;
     }
     const cleanHref = cleanUrl(href);
     if (cleanHref === null) {
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..94337d74 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,3 +1,4 @@
+import { escapeHtmlEntities } from './helpers.ts';
 import type { Tokens } from './Tokens.ts';
 import type { _Parser } from './Parser.ts';
 
@@ -48,3 +49,25 @@ export class _TextRenderer<RendererOutput = string> {
     return raw as RendererOutput;
   }
 }
+
+/**
+ * AltTextRenderer
+ * TextRenderer for image alt attributes. The result is escaped keeping existing
+ * character references, so an `&` in literal content must be encoded here.
+ */
+export class _AltTextRenderer<RendererOutput = string> extends _TextRenderer<RendererOutput> {
+  codespan({ text }: Tokens.Codespan): RendererOutput {
+    return escapeHtmlEntities(text, true) as RendererOutput;
+  }
+
+  text(token: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    return (token.type === 'escape' ? escapeHtmlEntities(token.text, true) : token.text) as RendererOutput;
+  }
+
+  link(token: Tokens.Link): RendererOutput {
+    // every `&` in an autolink is literal
+    return token.autolink
+      ? escapeHtmlEntities(token.text, true) as RendererOutput
+      : super.link(token);
+  }
+}

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The repro script passes, the spec tests pass (2037/2037) and the unit tests pass (260/260).

I ran new inputs through `.crew/probe/a.mjs` with default options, `gfm: false`, `pedantic` and `breaks`, comparing against an emulation of the old image rendering:

- **Literal content:** code spans (including `&#x26;`, `&lt;`, `&copy;`, multi-line, and `\|` in a table) and backslash escapes now keep their `&` literal in `alt`.
- **Nesting:** emphasis, strikethrough, links, nested images, reference-style images, headings, task lists and linked images behaved the same way.
- **Autolinks:** `<…>` autolinks in `alt` now keep `&` literal. Bare URLs inside `alt` are plain text, so their references are still honoured.
- **Should be unchanged:** real character references in plain text, raw HTML, titles, and extension renderer output were not double-encoded.
- **Invalid URL fallback:** when the image falls back to its alt text, that text now shows the literal `&` too, which is correct.

Every changed output I inspected in the displayed results was a correct change. Part of the probe output was cut off in the display, mostly in the middle option sets, and I didn't review those lines. The old-behaviour comparison is an emulation through a renderer override, not a build of the previous commit.

I didn't run the type check or lint. The only files I added are under `.crew/probe/`. Running the build also rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 130 s.
