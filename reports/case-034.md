# Report: case-034

Run: case-034-20261222185619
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
expected: "<p><img src=\"a.png\" alt=\"foo\nbar\"></p>\n<p><img src=\"b.png\" alt=\"foo\nbar\"></p>\n<p><img src=\"c.png\" alt=\"foo\nbar\"></p>\n"
actual:   "<p><img src=\"a.png\" alt=\"foobar\"></p>\n<p><img src=\"b.png\" alt=\"foobar\"></p>\n<p><img src=\"c.png\" alt=\"foobar\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 16209f52c1; older ones cannot be built).

## Cause
I fixed it: a hard line break inside image alt text now becomes a newline instead of disappearing.

**Cause:** Image alt text is rendered with the plain-text renderer, and its `br()` method in `src/TextRenderer.ts` returned an empty string. Both hard break forms (trailing backslash and two trailing spaces) were dropped, joining `foo` and `bar` into `foobar`. This affected inline and reference-style images alike.

**Fix:** `br()` now returns `'\n'`. It's a one-line change.

**Checks:** After `npm run build:esbuild`, `.crew/repro.mjs` passed. The spec tests (1983) and unit tests (242) had no failures, and ESLint was clean on the changed file. I didn't run the type, UMD or CJS tests.

The same method also applies to anything else that uses the plain-text renderer, such as an extension that extracts heading text. Those will now get a newline for a hard break too.

The build, spec tests, unit tests and ESLint on `src/TextRenderer.ts` all passed when rerun as one unpiped command (exit 0).

## Fix
Branch crew/case-034-20261222185619, commit 07c00c504c870e3ea43d3d913d8fa21d9e8f7f17.
Changed files: src/TextRenderer.ts
```diff
diff --git a/src/TextRenderer.ts b/src/TextRenderer.ts
index 7ba508c9..c0aa8fd4 100644
--- a/src/TextRenderer.ts
+++ b/src/TextRenderer.ts
@@ -41,7 +41,7 @@ export class _TextRenderer<RendererOutput = string> {
   }
 
   br(): RendererOutput {
-    return '' as RendererOutput;
+    return '\n' as RendererOutput;
   }
 
   checkbox({ raw }: Tokens.Checkbox): RendererOutput {

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The change is one line: `TextRenderer.br()` now returns `'\n'` instead of `''`.

**Checks**
- **Your exact input:** with `{"renderExact":true,"silent":true}`, the output matches the expected output character for character.
- **Edge cases:** I ran inputs under default, `breaks`, `gfm:false` and `pedantic` options. They covered CRLF, consecutive breaks, nested emphasis, links and images, reference forms, headings, lists, blockquotes and table-like input. Where output changed from the old behaviour and differed from markdown-it, the line break itself was still correct. I simulated the old behaviour by patching `br()` back to `''`.
- **Tests:** the spec tests (1983) and unit tests (242) pass. I didn't run lint or type checks.

**Remaining differences, not caused by this fix**
- **Break at the very end of alt text:** `![foo\\\n](a.png)` and `![foo  \n](a.png)` keep the backslash or spaces (`alt="foo\` then a newline). markdown-it gives `alt="foo` then a newline. Link text does the same (`[foo\\\n](a)`), and the old code produced the same image output. It comes from how breaks are tokenized, not from this change, and fixing it would be a separate change.
- **Single trailing space:** `![foo \nbar](a.png)` keeps the space before the newline, as before.
- **`~~` with `gfm:false` or `pedantic`:** the tildes stay literal in the alt text, but the newline is now preserved.

**One side effect to know about:** `TextRenderer` is public, so any extension that uses it for plain text now gets `\n` for a hard break. For example, a custom heading renderer now gets `foo\nbar` from a two-line setext heading, where it used to get `foobar`. That seems right, but it could affect something like slug generation.

My scripts are in `.crew/probe/`. The build also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
