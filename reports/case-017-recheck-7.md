# Report: case-017

Run: case-017-20261223150227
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
Image alt text now keeps `&` encoded for code spans and backslash escapes. The repro prints PASS and exits 0, and all 2037 spec tests pass. I didn't read the unit-test output: my grep for its pass/fail summary returned nothing, so that suite is unconfirmed.

**Cause:** `Renderer.image` builds the alt text with `TextRenderer`. `TextRenderer` returned code span text and escape text unescaped. The alt's final `escapeHtmlEntities` call doesn't re-encode `&` that starts an entity. So `&amp;` inside a code span, or the `&` from `\&`, came out one level of encoding short.

**Fix:** in `src/TextRenderer.ts`, `codespan` now returns `escapeHtmlEntities(text, true)`. `text()` does the same for `escape` tokens. Plain text and other token types are unchanged.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` run as one command exited 0, with no failures reported. The repro already printed PASS and exited 0 in the earlier run.

## Fix
Branch crew/case-017-20261223150227, commit 1af758a1091b451097abd35eb7dce24d86f74789.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..c104fa7e 100644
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
@@ -28,8 +29,11 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  text({ text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
-    return text as RendererOutput;
+  text(token: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    if (token.type === 'escape') {
+      return escapeHtmlEntities(token.text, true) as RendererOutput;
+    }
+    return token.text as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

The fix does not match the expected output on two of the seven images in the given input. I built it with `npm run build:esbuild` and ran `.crew/probe/a.mjs`.

| Input | Actual | Expected |
|---|---|---|
| ``![`&#38;`](u)`` | `&amp;#38;` | `&amp;amp;#38;` |
| `![&#38;amp;](u)` | `&amp;amp;` | `&amp;amp;amp;` |

The other five images in that input match. They are ``![`&amp;amp;`](u)``, `![\&amp;amp;](u)`, `![&amp;amp;](u)`, ``![**a `&amp;amp;`**](u)`` and the nested ``![![`&amp;amp;`](i)](u)``.

I also tried 14 extra inputs. They covered the following:
- `<b>` and `&` in alt text, with and without a code span.
- A reference-style image.
- A title containing `&amp;`.
- An empty alt.
- An unclosed backtick.
- `&copy;` in alt text, with and without a code span.
- Strikethrough around a code span.
- A hard line break inside alt text.
- A code span outside an image.
- A code span inside a link.

None of them looked wrong, but I had no expected output for them, so I only checked them by eye.

VERDICT: BROKEN — ``![`&#38;`](u)`` and `![&#38;amp;](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
