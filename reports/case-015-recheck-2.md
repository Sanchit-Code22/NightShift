# Report: case-015

Run: case-015-20261223064630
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
The repro now passes. The spec suite passes (2049 tests, 0 failures). I didn't read the unit-test result: my grep for its summary line printed nothing, so unit tests are unconfirmed. I also didn't run lint or the type check.

**Cause:** The image renderer builds the alt text by rendering the label's tokens as plain text, then escaping it without re-encoding `&`. Autolink text, such as `<https://example.com/?a=1&amp;amp;b=2>`, is literal. The final escaping step treated the `&amp;` and `&#38;` inside it as existing entities and left them alone, so they came out decoded one level too far.

**Fix:** In `imageTextTokens` in `src/Renderer.ts`, I now escape the text tokens inside autolink tokens with `escapeHtmlEntities(text, true)`. Every `&` in them is encoded and survives the alt escaping as literal text. Codespans and escapes were already handled this way.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the build, the spec tests, the unit tests and the repro. Lint and the type check were not run.

## Fix
Branch crew/case-015-20261223064630, commit 040dfd61bdc70e31896c748d31640bea8ed2d96b.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..1864a448 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,10 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // autolink text is literal: every `&` must survive the alt escaping
+      return { ...token, tokens: token.tokens.map((t) => t.type === 'text' ? { ...t, text: escapeHtmlEntities(t.text, true) } : t) };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix doesn't hold. Three of the nine inputs in the issue still give the wrong output (built with `npm run build:esbuild`, run with options `{"renderExact":true,"silent":true}`, script at `.crew/probe/p.mjs`). The other six match the expected output.

| Input | Actual alt | Expected alt |
|---|---|---|
| `![<https://example.com/?a=&#38;>](u)` | `https://example.com/?a=&amp;#38;` | `https://example.com/?a=&amp;amp;#38;` |
| `![<https://example.com/?a=&copy;&#x26;>](u)` | `https://example.com/?a=&amp;copy;&amp;#x26;` | `https://example.com/?a=&amp;amp;copy;&amp;amp;#x26;` |
| `![<a&b@example.com>](u)` | `a&amp;b@example.com` | `a&amp;amp;b@example.com` |

Only the `&amp;amp;` autolink cases get the extra escaping. Numeric and named entities and the bare `&` email autolink get one escape too few.

The output is the same with `{gfm:false}` and with default options.

VERDICT: BROKEN — `![<https://example.com/?a=&#38;>](u)`, `![<https://example.com/?a=&copy;&#x26;>](u)`, `![<a&b@example.com>](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
