# Report: case-015

Run: case-015-20261222225704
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
expected: "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&amp;copy;&amp;#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
actual:   "<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&#38;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=&copy;&#x26;\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?q=&quot;a&quot;&amp;&#39;b&#39;\"></p>\n<p><img src=\"u\" alt=\"mailto:a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"a https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"https://example.com/?a=1&amp;b=2\"></p>\n<p><img src=\"u\" alt=\"a&amp;b@example.com\"></p>\n<p><img src=\"u\" alt=\"&amp;\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 288349d9b6; older ones cannot be built).

## Cause
**Cause:** An image's alt text is built by rendering its inner tokens with the plain-text renderer, and the result is then HTML-escaped without encoding `&`. Text inside an autolink (`<https://…&amp;…>`, `<mailto:…>`) is literal, because autolinks don't decode entities. But that final escape treated sequences like `&amp;` and `&#38;` as already-valid entities and left them alone. So `&amp;` in an autolink's text came out as `&amp;` instead of `&amp;amp;`.

**Fix:** In `imageTextTokens` in `src/Renderer.ts`, text tokens inside an autolink link are now escaped with `&` encoding before the alt text is rendered. Other alt text is unchanged.

**Checks:** `.crew/repro.mjs` now passes. The spec suite, the unit tests (2049) and `tsc --noEmit` also pass.

I did not run the lint, `test:types` or recheck scripts.

The full chain now passes: `npm run build:esbuild && npm run test:specs && npm run test:unit && npx tsc --noEmit`. The earlier failure was the `tsc` error I introduced, which I fixed by changing `token.tokens` to `(token.tokens || [])`.

The unit run in this chain reports 275 passing and 0 failing. `.crew/repro.mjs` also still passes.

## Fix
Branch crew/case-015-20261222225704, commit 8177cb20c37a35b548de7606ed0164b52981254d.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..376a538b 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,10 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // autolink text is literal: entity-like sequences are not references
+      return { ...token, tokens: (token.tokens || []).map((t) => t.type === 'text' ? { ...t, text: escapeHtmlEntities(t.text, true) } : t) };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix does not match the expected output on three of the nine given inputs.

I rebuilt with `npm run build:esbuild` and ran the exact input through `new Marked({renderExact:true,silent:true}).parse()`, using `.crew/probe/b.mjs`. Inputs 1, 4, 5, 6, 7 and 9 match the expected output character for character. These three do not:

| Input | Got | Expected |
|---|---|---|
| `![<https://example.com/?a=&#38;>](u)` | `alt="https://example.com/?a=&amp;#38;"` | `alt="https://example.com/?a=&amp;amp;#38;"` |
| `![<https://example.com/?a=&copy;&#x26;>](u)` | `alt="https://example.com/?a=&amp;copy;&amp;#x26;"` | `alt="https://example.com/?a=&amp;amp;copy;&amp;amp;#x26;"` |
| `![<a&b@example.com>](u)` | `alt="a&amp;b@example.com"` | `alt="a&amp;amp;b@example.com"` |

The three failures share a pattern. The `&` is escaped once, but the expected output escapes it twice.

The other inputs I tried were `gfm:false`, `breaks:true`, titles, reference-style images, code spans and a plain `&` in the alt text. None of those has an expected output to compare against, so they only show behaviour and don't confirm the fix.

I changed no files apart from the scripts and `out.txt` under `.crew/probe/`.

VERDICT: BROKEN — `![<https://example.com/?a=&#38;>](u)`, `![<https://example.com/?a=&copy;&#x26;>](u)`, `![<a&b@example.com>](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
