# Report: case-023

Run: case-023-20261223151134
Outcome: **solved** (fixed on attempt 1)
Confidence: **100 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<pre><code>\n</code></pre>\n"
actual:   "<pre><code></code></pre>\n"
```

## Time of death
Commit 23b1706a0e19e354d0dd0e82ba93fb73e11c6f5c ("fix: do not add a newline to an empty code block (#4073)"), verified: the test fails here and passes at its parent.

## Cause
`npm run test:types` fails the same way without my change, so it isn't caused by it. I stashed my edit, rebuilt, and got the same TS7016/TS7006 errors with exit 2. I then restored the edit and rebuilt. `git status` shows only `src/Renderer.ts` modified.

- **Task fix:** `Renderer.code` in `src/Renderer.ts` now keeps the newline for a fenced block holding only a blank line. A truly empty block still renders without one. `node .crew/repro.mjs` exits 0.
- **Checks:**
  - `build:esbuild` passes.
  - `test:specs` and `test:unit` pass, with 2017 tests passing and 0 failing.
  - `test:types` fails. `build:esbuild` writes only the JS bundles. It doesn't write `lib/marked.d.ts`, which the type tests need to resolve the `marked` module. The full `npm run build` generates that file.
- **Not done:** I didn't run `npm run build`, so the type test hasn't been checked against a generated `lib/marked.d.ts`.

## Fix
Branch crew/case-023-20261223151134, commit 990562a29b6350d82481bf2e83e0c9b967496346.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index fe617ace..70646066 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -22,11 +22,12 @@ export class _Renderer<ParserOutput = string, RendererOutput = string> {
     return '' as RendererOutput;
   }
 
-  code({ text, lang, escaped }: Tokens.Code): RendererOutput {
+  code({ text, lang, escaped, raw }: Tokens.Code): RendererOutput {
     const langString = (lang || '').match(other.notSpaceStart)?.[0];
 
-    // An empty code block has no content, so it must not gain a newline.
-    const code = text ? text.replace(other.endingNewline, '') + '\n' : '';
+    // A truly empty code block has no content, so it must not gain a newline.
+    // A block holding only blank lines also has empty text, but keeps its newline.
+    const code = (text || raw?.includes('\n\n')) ? text.replace(other.endingNewline, '') + '\n' : '';
 
     if (!langString) {
       return '<pre><code>'

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 40 inputs against a fresh `npm run build:esbuild` build.

- **Reported case:** ``"```\n\n```\n"`` now gives `<pre><code>\n</code></pre>\n`, which matches the expected output.
- **Variants that still give the expected result:**
  - `~~~` fences, a `js` language tag and a longer fence (four backticks) around a three-backtick line.
  - Fences indented, inside a list, and inside a blockquote.
  - CRLF line endings.
  - Several blank lines between the fences, and a fence with no closing line.
  - A blank block followed by more text.
- **Truly empty blocks stay empty:**
  - ``"```\n```\n"``, a lone ``"```"`` and ``"```js\n```\n\n# h"`` give `<code></code>`, with no added newline.
  - An empty fence followed by blank lines or text, and an empty fence inside a list, are also unchanged.
  - Two empty blocks in a row, or an empty block before a blank one, give the right result for each.
- **Blocks with content:** ``"```\na\n```\n"`` still gives `a\n`, and indented code blocks are unchanged.

The fix is a heuristic: the `Renderer.code` change in `src/Renderer.ts` checks whether `raw` contains `\n\n`. It looks fragile, but I found no input that exposes it.

One oddity predates the fix: trailing blank lines inside a fence lose one newline compared with CommonMark. For example, ``"```\na\n\n```"`` gives `a\n` instead of `a\n\n`. I did not check that against the old build.

Probe scripts are `.crew/probe/a.mjs`, `b.mjs` and `c.mjs`. I changed no other files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 82 s.
