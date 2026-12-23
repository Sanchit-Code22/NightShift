# Report: case-017

Run: case-017-20261223132444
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
`npm run test:types` still fails, and the cause isn't my change. `lib/` has no `marked.d.ts`, because `npm run build:esbuild` only produces the JS bundles and the type check needs the declaration file from the full `npm run build`. TypeScript therefore reports TS7016, "Could not find a declaration file for module 'marked'", and 50 errors follow in `test/types/*`.

I didn't run the full build, because it also generates man pages and I haven't confirmed it works under this sandbox.

- **Fix for the task:** `src/TextRenderer.ts` now escapes code-span text and backslash-escaped characters, so image alt text keeps a literal `&` as `&amp;`. `node .crew/repro.mjs` exits 0.
- **Passing checks:** `npm run build:esbuild` succeeds. `npm run test:specs` passes all 2037 tests and `npm run test:unit` passes all 260.
- **Type check:** the stashed baseline showed the same 50 errors as my change, so my change introduced none of them. Running `npm run build` first should clear them, but I haven't confirmed that.
- **Unchanged:** I didn't touch any test files or unrelated code.

## Fix
Branch crew/case-017-20261223132444, commit e49b54941b33dbf6aa33f02f46c674865a93b1f0.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index c0aa8fd4..b6663b52 100644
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
@@ -28,8 +29,9 @@ export class _TextRenderer<RendererOutput = string> {
     return text as RendererOutput;
   }
 
-  text({ text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
-    return text as RendererOutput;
+  text({ type, text }: Tokens.Text | Tokens.Escape | Tokens.Tag): RendererOutput {
+    // A backslash-escaped character is literal, so it must not join its neighbours into a reference.
+    return (type === 'escape' ? escapeHtmlEntities(text, true) : text) as RendererOutput;
   }
 
   link({ text, tokens }: Tokens.Link): RendererOutput {

```

## Second opinion
Verdict: BROKEN

The fix does not give the expected output on the reported input.

Two of the seven cases differ from the expected output:

| Input | Expected alt | Got alt |
|---|---|---|
| ``![`&#38;`](u)`` | `&amp;amp;#38;` | `&amp;#38;` |
| `![&#38;amp;](u)` | `&amp;amp;amp;` | `&amp;amp;` |

The other five cases match. The full comparison against the expected output returned `false`.

I did not find any other inputs that give a wrong output. ``![`&`](u)``, a reference-style image with a code span, and an image inside a link all behaved consistently.

The probe script is `.crew/probe/a.mjs`. `git status` showed no uncommitted changes, so I did not look at the fix's diff.

VERDICT: BROKEN — ``![`&#38;`](u)`` and `![&#38;amp;](u)` give wrong output.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 103 s.
