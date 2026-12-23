# Report: case-015

Run: case-015-20261223102501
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
expected: "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;copy;&amp;#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
actual:   "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&copy;&#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 288349d9b6; older ones cannot be built).

## Cause
**Cause:** An autolink inside an image's alt text (`![<https://…&amp;b>](u)`) was rendered as plain text, and the final alt escaping then treated `&amp;` and `&#38;` as real entities. Autolinks never resolve entities, so the `&` should have been escaped to `&amp;`. The normal `link` renderer already does this, but the image path skipped it.

**Fix:** In `src/Renderer.ts`, `imageTextTokens` now escapes the text tokens of autolink tokens with `escapeHtmlEntities(text, true)` before the alt text is built. This applies at any nesting depth, so the image-in-image case is covered too.

`node .crew/repro.mjs` now prints PASS and exits 0. The 275 unit tests and 2049 spec tests pass. I did not run lint, the types check or the other `npm test` steps.

The fix is verified. I ran `npm run build:esbuild && npm run test:unit && npm run test:specs` as a single command, and it exited 0. The earlier run of `node .crew/repro.mjs` printed PASS. I didn't run lint or the types check.

## Fix
Branch crew/case-015-20261223102501, commit 91abcfe45f1aa1835d1ae86eda4441fa9217a4ee.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..d68113fe 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,13 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // references are not resolved inside an autolink, so `&` is literal
+      return {
+        ...token,
+        tokens: token.tokens.map((t) => 'text' in t ? { ...t, text: escapeHtmlEntities(t.text, true) } : t),
+      };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: HOLDS

The fix holds. All nine inputs from the report give exactly the expected output, character for character.

The fix is in the working tree and the build ran clean. The probes are in `.crew/probe/` (`a.mjs`, `b.mjs`, `out.txt`).

**Input decoding:** My first probe (`a.mjs`) had one `&amp;` too many on several inputs, because I misread the escaped entry text. I discarded it and reran as `b.mjs` with the literal inputs, such as `a=1&amp;b=2`.

I also ran about 25 extra inputs under both `{renderExact:true, silent:true}` and default options. The results were identical in both runs and looked right:
- **Autolinks outside images:** `<https://…&amp;b>` standalone and inside a link gives `&amp;amp;` in both the `href` and the link text.
- **Nested constructs:** an image inside a link, and a link and an image inside an image alt, still work.
- **Reference images:** `![<https://…&amp;>][r]` gives `&amp;amp;` in the alt, matching the inline form.
- **Mixed content:** two autolinks plus plain text in one alt, and an alt mixing a non-autolink `<a&amp;b@example.com>` with an autolink `<https://x.y/?&lt;>`, come out as expected.
- **Unchanged behaviour:** plain-text `&`, `&amp;` and `&lt;` in alt text, raw HTML, quotes and `title` attributes all behave as before. Plain text that is not an autolink, such as `![https://e.com/?a=1&amp;b=2](u)`, keeps a single `&amp;`.

One inconsistency I did not chase. A bare GFM URL in an alt, `![www.e.com/?a&amp;b](u)`, gives a single `&amp;`, while the bracketed autolink gives `&amp;amp;`. It is outside the reported inputs. I didn't check whether it predates the fix, since I can't change files here.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 94 s.
