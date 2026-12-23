# Report: case-034

Run: case-034-20261223094117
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
**Cause:** `TextRenderer.br()` in `src/TextRenderer.ts` returned `''`. Image alt text is rendered with this text renderer, so a line break inside the alt text was dropped and "foo" and "bar" ran together as `foobar`.

**Fix:** `br()` now returns `'\n'`, so the alt text keeps its line break.

**Checks:** After rebuilding, `.crew/repro.mjs` prints PASS. The spec suite passes (1983 tests) and so do the unit tests (242). I didn't run lint, the type check or the other `npm test` steps.

## Fix
Branch crew/case-034-20261223094117, commit 3fe6b377210534e9d849b45f279acc1fcd8ec8a1.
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

The fix holds for the reported input and for every close variant I tried. I built with `npm run build:esbuild` and ran `.crew/probe/a.mjs`, which I wrote and ran. It covers 22 inputs under `{renderExact:true,silent:true}`, `{breaks:true}` and `{gfm:false}`.

**The reported case:** the output matches the expected output exactly: `alt="foo\nbar"` for the backslash break, the two-space break and the reference-style image.

**Variants that came out correct:**
- Inline markup inside the alt text (`a *b*\` gives `a b\nc`) and a nested image.
- A title on the image.
- Two-space breaks with indentation on the next line (`a  \n  b`).
- CRLF after the backslash.
- Collapsed and shortcut reference images whose label contains a backslash break.
- Entities, and raw `<br>` text, which is escaped.
- Images inside list items, blockquotes and GFM tables.
- Non-image text and links, which still render `<br>` (`foo\⏎bar  ⏎baz` gives `foo<br>bar<br>baz`, and `[link\⏎text]` gives `link<br>text`).
- The unclosed `![a\⏎b]`, which still renders `<br>`.

**Differences from CommonMark, in a case unlikely to matter:**
- A break at the very end of the alt text keeps the raw characters: `![a\⏎](x.png)` gives `alt="a\\\n"` and `![a␠␠⏎](x.png)` gives `alt="a  \n"`. CommonMark would give `a⏎`. I did not compare against the pre-fix build, so I can't say whether this predates the fix.

I changed no files apart from the scripts under `.crew/probe/`. `git diff --stat` printed nothing, so there are no tracked changes in the worktree. The build rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
