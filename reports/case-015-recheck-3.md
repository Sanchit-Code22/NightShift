# Report: case-015

Run: case-015-20261223080053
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
The bug is fixed: `node .crew/repro.mjs` now passes. The unit tests (275) and spec tests (2049) also pass, and `tsc` is clean. I ran those two suites before a final type-only tweak, then re-ran only `tsc` and the repro.

**Cause:** An autolink inside image alt text (`![<https://…?a=1&amp;b=2>](u)`) keeps its text exactly as written, because the lexer doesn't entity-escape it. The renderer's final alt escaping leaves existing entities like `&amp;` alone, so `&amp;` came out as `&amp;` instead of `&amp;amp;`.

**Fix:** In `src/Renderer.ts`, `imageTextTokens` now fully encodes the text tokens inside autolink tokens (`escapeHtmlEntities(text, true)`). That is the same treatment it already gave codespans and escapes. Plain text and non-autolink links are unchanged.

I re-ran the full check after the last edit, and it now passes. `npm run test:unit` and `npm run test:specs` exit 0, and so does `npx tsc --noEmit`. The earlier failure was only the type error `'token.tokens' is possibly 'undefined'`, which I fixed with `token.tokens?.map(...)`. The repro `node .crew/repro.mjs` still passes.

The fix is the one I described before. In `src/Renderer.ts`, `imageTextTokens` now fully encodes the text of autolink tokens inside image alt text.

## Fix
Branch crew/case-015-20261223080053, commit 170c8de9ce3234a965ae4491bd9462ded5f9d730.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..474f52f8 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,13 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // Autolink text is literal, not entity-escaped by the lexer.
+      return {
+        ...token,
+        tokens: token.tokens?.map((t) => t.type === 'text' ? { ...t, text: escapeHtmlEntities(t.text, true) } : t),
+      };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix doesn't hold. I built with `npm run build:esbuild` and ran the probe script at `.crew/probe/a.mjs` with `{renderExact:true,silent:true}`. Three of the nine inputs from the report still give the wrong output. The `&amp;amp;` cases and the plain-`&` inputs I added match what I'd expect.

Inputs that still give a wrong `alt`:
- `![<https://example.com/?a=&#38;>](u)`
  - Got `https://example.com/?a=&amp;#38;`.
  - Expected `https://example.com/?a=&amp;amp;#38;`.
- `![<https://example.com/?a=&copy;&#x26;>](u)`
  - Got `https://example.com/?a=&amp;copy;&amp;#x26;`.
  - Expected `https://example.com/?a=&amp;amp;copy;&amp;amp;#x26;`.
- `![<a&b@example.com>](u)`
  - Got `a&amp;b@example.com`.
  - Expected `a&amp;amp;b@example.com`.

The pattern is that a `&` inside an autolink in alt text is escaped only once for these three. The expected output escapes it twice, once for the autolink text and once for the alt attribute. The URL inputs with `&amp;amp;`, quotes or `mailto:`, and the nested and bold cases, do get the double escape.

I didn't change any files besides my scripts under `.crew/probe/`.

VERDICT: BROKEN — `![<https://example.com/?a=&#38;>](u)`, `![<https://example.com/?a=&copy;&#x26;>](u)`, `![<a&b@example.com>](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 93 s.
