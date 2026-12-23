# Report: case-017

Run: case-017-20261223102737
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
The type check fails the same way without my change, so it isn't caused by it.

**Fix:** In `src/TextRenderer.ts`, `codespan` now HTML-escapes its text, including `&`. The `text` method now escapes the character of an `escape` token (such as `\&`), including `&`. Before this, `` `&amp;` `` and `\&amp;` lost one level of `&amp;` in image `alt` text.

**Checks:**
- `.crew/repro.mjs` exits 0.
- `npm run test:specs` and `npm run test:unit` pass (2037 tests in total, 0 failures).
- `npm run test:types` fails on `test/types/walk-tokens.ts` with TS7016 and TS7006: it can't find a declaration file for `marked`, and `token` implicitly has type `any`. It fails the same way with my change stashed.

The type check needs `lib/marked.d.ts`, which only the full `npm run build` generates. `build:esbuild` doesn't produce it. I didn't run the full build, and I didn't touch the test files.

## Fix
Branch crew/case-017-20261223102737, commit 0bc425ebbc937a486e8edd2ad5dd5f13f8bac7f8.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..6b6cfa82 100644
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
@@ -28,8 +29,9 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  text({ text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
-    return text as RendererOutput;
+  text(token: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    // An escaped `&` is literal and must not combine with following text into a reference.
+    return (token.type === 'escape' ? escapeHtmlEntities(token.text, true) : token.text) as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

The fix does not hold: the build output differs from the expected output on two of the seven inputs. The other five match.

- **`![`&#38;`](u)`**
  - Expected: `alt="&amp;amp;#38;"`.
  - Got: `alt="&amp;#38;"`.
  - The inline code `&#38;` is escaped one time fewer than the expected output.
- **`![&#38;amp;](u)`**
  - Expected: `alt="&amp;amp;amp;"`.
  - Got: `alt="&amp;amp;"`.

These two are a mismatch against the stated expected output, not a regression. They also differ from the "Actual" output you gave: line 2 was `&#38;` and line 5 was `&amp;amp;amp;` before the fix.

I also probed 21 other inputs, including images with nested emphasis, HTML and quotes in the alt text, reference-style images, newlines in the alt text, titles, and links and plain code outside images. None of them looked like regressions, but I didn't compare them against a reference.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. `git status` showed no other changes. I ran `npm run build:esbuild`, which rewrote the git-ignored files in `lib/`.

VERDICT: BROKEN — inputs `![`&#38;`](u)` and `![&#38;amp;](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
