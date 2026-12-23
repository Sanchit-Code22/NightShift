# Report: case-017

Run: case-017-20261223064818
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
The bug is fixed, and the type check passes once the full build has run.

- **Cause:** `TextRenderer` returned raw text for code spans and for backslash escapes such as `\&`. Image alt text is built from it, so those ampersands weren't encoded. `Renderer.image` then escapes the alt without re-encoding anything that looks like an entity, so they stayed wrong.
- **Fix:** in `src/TextRenderer.ts`, `codespan` and `text` (for `escape` tokens) now return `escapeHtmlEntities(text, true)`. That is the only file changed.
- **Earlier `test:types` failure:** it wasn't caused by my change. `build:esbuild` doesn't generate `lib/marked.d.ts`, and the type check needs it. Running the full `npm run build` creates it, and `test:types` then passes.
- **Checks:** `node .crew/repro.mjs` exits 0, with 260 unit tests and 2037 spec tests passing. `npm run build` and `npm run test:types` also pass.
- **Not run:** `npm run test:lint` and the full `npm test`.
- **Prompt vs repro:** the expected output in the task prompt has one more level of `&amp;` than `.crew/repro.mjs` checks. I went by the repro.

## Fix
Branch crew/case-017-20261223064818, commit c45f048e84b144d70656380089946dfd8d127a3a.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..f714af77 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -1,5 +1,6 @@
 import type { Tokens } from './Tokens.ts';
 import type { _Parser } from './Parser.ts';
+import { escapeHtmlEntities } from './helpers.ts';
 
 /**
  * TextRenderer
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
+  text(token: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    return (token.type === 'escape' ? escapeHtmlEntities(token.text, true) : token.text) as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

The fix doesn't produce the expected output for the given input. Two of the seven lines are wrong:

- **`![`&#38;`](u)`:** I got `alt="&amp;#38;"`. The expected output is `&amp;amp;#38;`.
- **`![&#38;amp;](u)`:** I got `alt="&amp;amp;"`. The expected output is `&amp;amp;amp;`.

The other five lines match: the codespan `&amp;amp;`, the backslash-escaped `&amp;amp;`, the plain `&amp;amp;`, the bold `a` with a codespan, and the nested image. The same inputs give the same result when I rerun them.

The first of the two wrong lines is a codespan holding a numeric entity. The second is a numeric entity in plain image text. So the fix seems to handle named entities but not numeric ones like `&#38;`.

I changed nothing apart from my probe script, `.crew/probe/a.mjs`. It also ran some extra inputs, such as quotes, `<b>`, reference images, linked images and titles. I didn't compare those against any expected output, so they don't change the verdict.

VERDICT: BROKEN — `![`&#38;`](u)` gives `&amp;#38;` (expected `&amp;amp;#38;`), and `![&#38;amp;](u)` gives `&amp;amp;` (expected `&amp;amp;amp;`).

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 102 s.
