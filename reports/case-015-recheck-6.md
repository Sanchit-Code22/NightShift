# Report: case-015

Run: case-015-20261223132225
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
The bug is fixed: `node .crew/repro.mjs` now prints PASS and exits 0. Spec tests (2049) and unit tests (275) all pass, and lint is clean.

**Cause:** Autolink text inside an image's alt text (`![<https://…&amp;b>](u)`) was passed to the plain-text renderer without its `&` characters escaped. The alt attribute is escaped afterwards, and that step leaves anything that already looks like an entity alone. Text such as `&amp;amp;` or `&#38;` therefore came out unchanged. Autolink text is literal, so every `&` in it should be escaped.

**Fix:** In `imageTextTokens` in `src/Renderer.ts`, autolink tokens now get their inner text tokens fully escaped. This matches how `link()` already treats autolink text outside images.

I didn't run `npm run test:types` or `npm run test:recheck`; the change adds no regex and no type changes.

## Fix
Branch crew/case-015-20261223132225, commit 4909afbda73949fbf52970e533552c713c8ed993.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..23d9652e 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,10 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink) {
+      // Autolink text is literal: every `&` must be escaped.
+      return { ...token, tokens: token.tokens.map((t) => (t.type === 'text' ? { ...t, text: escapeHtmlEntities(t.text, true) } : t)) };
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix does not hold. Three of the nine inputs from the symptom still give the wrong output, after a fresh `npm run build:esbuild`. The script is `.crew/probe/a.mjs`.

| Input | Expected `alt` | Actual `alt` |
|---|---|---|
| `![<https://example.com/?a=&#38;>](u)` | `…?a=&amp;amp;#38;` | `…?a=&amp;#38;` |
| `![<https://example.com/?a=&copy;&#x26;>](u)` | `…?a=&amp;amp;copy;&amp;amp;#x26;` | `…?a=&amp;copy;&amp;#x26;` |
| `![<a&b@example.com>](u)` | `a&amp;amp;b@example.com` | `a&amp;b@example.com` |

The other six inputs match the expected output. These were the `&amp;amp;` URL cases, the quotes case, the mailto case, the bold case, the nested image and the nested link.

Autolinks outside an image looked unchanged to me. A bare `<a&b@example.com>` gives `href="mailto:a&amp;b@example.com"` and `<https://e.com/a&b>` gives `href="https://e.com/a&amp;b"`. I did not compare these against the original code.

`git status` showed no changes to `src/`, so the fix may already be committed. I did not check that.

VERDICT: BROKEN — `![<https://example.com/?a=&#38;>](u)`, `![<https://example.com/?a=&copy;&#x26;>](u)` and `![<a&b@example.com>](u)`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
