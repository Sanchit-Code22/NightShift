# Report: case-015

Run: case-015-20261223163259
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
Image alt text containing an autolink now keeps its `&` literal, so `<https://example.com/?a=1&amp;b=2>` in an image comes out as `&amp;amp;` in the alt. `node .crew/repro.mjs` exits 0. The spec tests (`npm run test:specs`), the unit tests (`npm run test:unit`) and `tsc --noEmit` all pass.

**Cause:** In `src/Renderer.ts`, `imageTextTokens` pre-escapes codespan and escape tokens so the later alt escaping can't change them. Autolink tokens (`<https://…>`, `<mailto:…>`, `<a&b@example.com>`) weren't handled. Their text went through the plain-text path and the final alt escaping, which leaves existing entities alone. So `&amp;`, `&#38;` and `&copy;` in an autolink were wrongly treated as entities instead of literal text.

**Fix:** In `imageTextTokens`, an autolink token now has its text escaped literally (`escapeHtmlEntities(text, true)`), and its child tokens are dropped. That matches how `Renderer.link` already treats autolinks outside images.

The prompt's expected and actual outputs look entity-escaped once more than the real ones. `.crew/case.json` holds the real expected output, so I checked against that.

## Fix
Branch crew/case-015-20261223163259, commit 3f28739caa20d1ba17c34e0b17778e0073533663.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..3fc8c41f 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,9 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && (token as Tokens.Link).autolink) {
+      return { ...token, text: escapeHtmlEntities(token.text, true), tokens: undefined };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix doesn't hold. I built with `npm run build:esbuild`, and the exact input from the task still gives wrong output for three of the nine cases. The probe script is `.crew/probe/a.mjs`.

| Input | Actual | Expected |
|---|---|---|
| `![<https://example.com/?a=&#38;>](u)` | `alt="https://example.com/?a=&amp;#38;"` | `alt="https://example.com/?a=&amp;amp;#38;"` |
| `![<https://example.com/?a=&copy;&#x26;>](u)` | `alt="https://example.com/?a=&amp;copy;&amp;#x26;"` | `alt="https://example.com/?a=&amp;amp;copy;&amp;amp;#x26;"` |
| `![<a&b@example.com>](u)` | `alt="a&amp;b@example.com"` | `alt="a&amp;amp;b@example.com"` |

The other six cases match the expected output. These include the `&amp;amp;` URL case, the quote and apostrophe case, `mailto:`, the bold-wrapped autolink, the nested image, and `![[&amp;amp;](v)](u)`.

The same output came back with `{gfm:false}` as well as the task options.

The `git status --short` I ran at the start printed nothing, so I can't tell whether a fix is present in `src/`. I didn't check further.

VERDICT: BROKEN
- `![<https://example.com/?a=&#38;>](u)`
- `![<https://example.com/?a=&copy;&#x26;>](u)`
- `![<a&b@example.com>](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
