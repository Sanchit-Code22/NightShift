# Report: case-045

Run: case-045-20261223141255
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
Image alt text now comes out as plain text, so the repro passes (`node .crew/repro.mjs` prints PASS and exits 0). The spec tests (1945) and unit tests (213) also pass. `npx tsc --noEmit` printed nothing, so I take it as clean. I didn't run lint or `test:types`.

**Cause:** `_TextRenderer` builds the plain text used for image alt attributes. Its `strong`, `em`, `del`, `link` and `image` methods returned the token's raw `text`, so the markers (`**`, `*`, `~~`) leaked into the alt. A codespan inside `**` showed the same way.

**Fix:**
- In `src/TextRenderer.ts`, those methods now render the token's child `tokens` with the text renderer, and fall back to `text` when there are none. Codespan text is still emitted as-is, which keeps `a *b*` for the last case.
- In `src/Parser.ts`, the text renderer now gets a reference to the parser so it can recurse.

The check you asked for passed. I ran `npm run build:esbuild && npx tsc --noEmit && npm run test:specs && npm run test:unit` as one chain, and it exited 0.

- **Build and types:** the build and `tsc --noEmit` both succeeded.
- **Spec tests:** the run reports `fail 0`. Some CommonMark and GFM sections show under 100% (for example "Entity and numeric character references" at 15 of 17). They did not fail the run, and I didn't check whether they differ from before my change.
- **Unit tests:** 213 of 213 passed.

The shell output was truncated in the middle, so I'm relying on the `fail 0` line and the exit code for the spec run.

## Fix
Branch crew/case-045-20261223141255, commit 0b63c7ccc0d9947b77cb82cd2a2f46d1128aa674.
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
index 15f724f9..aae9822d 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -5,21 +5,27 @@ import type { Tokens } from './Tokens.ts';
  * returns only the textual part of the token
  */
 export class _TextRenderer<RendererOutput = string> {
+  parser!: { parseInline(tokens: Tokens.Generic[], renderer?: unknown): unknown };
+
+  private inline(tokens: Tokens.Generic[] | undefined, text: string): RendererOutput {
+    return (tokens ? this.parser.parseInline(tokens, this) : text) as RendererOutput;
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
@@ -30,12 +36,12 @@ export class _TextRenderer<RendererOutput = string> {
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

I couldn't break the fix.

I built with `npm run build:esbuild` and ran probes from `.crew/probe/a.mjs`. I ran each input with `{silent:true}`, `{silent:true, gfm:false}` and `{silent:true, pedantic:true}`.

- **Reported input:** all 7 cases match the expected output, including `**a `*b*`**` → `alt="a *b*"`.
- **Reference-style images:** `![**a**][r]` and the collapsed form both give `alt="a"`.
- **Nested images and links:** a link inside an image and an image inside an image both flatten correctly, e.g. `![a ![b *c*](i) d](x.png)` → `alt="a b c d"`. An image inside a link works too.
- **Escapes and entities:** `\*a\*` gives `*a*`, and `<b>`, `&amp;` and `"` are escaped. Underscores inside a word (`a_b_c`) and a multi-line alt behave correctly. The title attribute is kept.
- **Empty and adjacent images:** `![](x.png)` gives an empty alt, and two adjacent images each get their own alt.
- **Strikethrough:** `~~a **b**~~` gives `a b` under gfm and `~~a b~~` under `gfm:false` or pedantic. That is correct, because strikethrough isn't parsed there.

`npm run test:specs` and `npm run test:unit` both pass. The unit run shows 1945 tests, 1945 pass and 0 fail. The only sandbox refusal reported was a macOS launch-services lookup, which I didn't tie to any test.

`git diff` shows no changes in `src/`, so I couldn't review the fix itself. The build did rewrite the git-ignored `lib/` files, which a commit leaves out.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
