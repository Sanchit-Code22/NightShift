# Report: case-015

Run: case-015-20261223091458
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
I've fixed the bug. `node .crew/repro.mjs` now prints PASS and exits 0, and the 2049 spec tests pass. The unit-test command's output was cut off (my `grep` filter matched nothing), so I haven't confirmed the unit tests. I also haven't run lint or the type check.

**Cause:** An autolink inside an image's alt text lost its literal `&` handling. The image renderer rebuilds the alt text from the inner tokens, then escapes it. `escapeHtmlEntities` leaves entity-looking text like `&amp;` or `&#38;` alone unless it's told to escape every `&`. Autolinks like `<https://…?a=1&amp;amp;b=2>` are meant to be literal, but their text was only escaped once instead of twice.

**Fix:** In `imageTextTokens` in `src/Renderer.ts`, autolink tokens now have their inner text tokens escaped with the escape-all flag before the alt attribute is escaped. This is the same treatment already given to codespans and escape tokens there.

The build, spec tests and unit tests all pass: `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. The earlier repro check also passed. I haven't run lint or the type check.

## Fix
Branch crew/case-015-20261223091458, commit 338220b85a850c3c79dd32e5cccf2dd0efa766e6.
Changed files: src/Renderer.ts
```diff
diff --git a/src/Renderer.ts b/src/Renderer.ts
index d936895d..b63815d5 100644
--- a/src/Renderer.ts
+++ b/src/Renderer.ts
@@ -15,6 +15,13 @@ function imageTextTokens(tokens: Token[]): Token[] {
     if (token.type === 'codespan' || token.type === 'escape') {
       return { ...token, text: escapeHtmlEntities(token.text, true) };
     }
+    if (token.type === 'link' && token.autolink && token.tokens) {
+      // Autolink text is literal: every `&` must be escaped, even entity-like ones.
+      return {
+        ...token,
+        tokens: token.tokens.map((t) => 'text' in t ? { ...t, text: escapeHtmlEntities(t.text, true) } : t),
+      } as Token;
+    }
     if ('tokens' in token && token.tokens) {
       return { ...token, tokens: imageTextTokens(token.tokens) };
     }

```

## Second opinion
Verdict: BROKEN

The fix does not hold. I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs` on the full input. Three of the nine images differ from the expected output.

| Input | Expected `alt` | Actual `alt` |
|---|---|---|
| `![<https://example.com/?a=&#38;>](u)` | `https://example.com/?a=&amp;amp;#38;` | `https://example.com/?a=&amp;#38;` |
| `![<https://example.com/?a=&copy;&#x26;>](u)` | `https://example.com/?a=&amp;amp;copy;&amp;amp;#x26;` | `https://example.com/?a=&amp;copy;&amp;#x26;` |
| `![<a&b@example.com>](u)` | `a&amp;amp;b@example.com` | `a&amp;b@example.com` |

The other six images match the expected output: the `&amp;amp;` URL, the quotes case, mailto, the bold wrapper, the nested image and `![[&amp;amp;](v)](u)`.

I changed no files apart from the script in `.crew/probe/`. `git status` was clean before I ran the probe, so I couldn't tell from the repo whether a fix was ever applied.

I also tried some extra inputs. None of them matches a stated expectation, so I treated them as informational only:
- A link with an autolink inside, `[<https://…&amp;amp;b=2>](u)`, renders a nested `<a>` and gives `&amp;amp;amp;` in the inner link.
- A plain autolink `<https://…&amp;amp;b=2>` also gives `&amp;amp;amp;`, so the double escaping applies to ordinary links too, not just image alt text.

VERDICT: BROKEN — `![<https://example.com/?a=&#38;>](u)`, `![<https://example.com/?a=&copy;&#x26;>](u)`, `![<a&b@example.com>](u)`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
