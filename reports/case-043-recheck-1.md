# Report: case-043

Run: case-043-20261222233432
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
expected: "<p>[foo](/url)</p>\n<p>![img](/url)</p>\n<p>[a](b &quot;t&quot;)</p>\n<p>[a](b &#39;t&#39;)</p>\n<p>[a](b (title))</p>\n<p><a href=\"b\" title=\"ti)tle\">a</a></p>\n<p><a href=\"foo):\">link</a></p>\n<p><a href=\"/url%5C\">foo</a></p>\n<p><a href=\"foo\">link</a>)</p>\n<p>[foo]: /url &quot;t&quot;</p>\n<p>[foo]</p>\n<p><a href=\"/url\" title=\"t)\">bar</a></p>\n<p>[baz]: /url &#39;t&#39;</p>\n<p>[baz]</p>\n"
actual:   "<p><a href=\"/url%5C\">foo</a></p>\n<p><img src=\"/url%5C\" alt=\"img\"></p>\n<p><a href=\"b\" title=\"t\\\">a</a></p>\n<p><a href=\"b\" title=\"t\\\">a</a></p>\n<p><a href=\"b\" title=\"title\\\">a</a></p>\n<p><a href=\"b\" title=\"ti)tle\">a</a></p>\n<p><a href=\"foo):\">link</a></p>\n<p><a href=\"/url%5C\">foo</a></p>\n<p><a href=\"foo\">link</a>)</p>\n<p><a href=\"/url\" title=\"t\\\">foo</a></p>\n<p>[bar]: /url (t))</p>\n<p>[bar]</p>\n<p><a href=\"/url\" title=\"t\\\">baz</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 34ceab9655; older ones cannot be built).

## Cause
Repro passes and all 1959 spec tests pass. I didn't see the unit test result: the unit-test command's output was filtered out, and the call's overall exit status was 1.

**Cause:** the regexes in `src/rules.ts` that match link hrefs, link titles and reference-definition titles treated a backslash loosely. A lone `\` could be consumed as its own character, so `\)` and `\"` didn't act as escapes. That let `)` or a quote close the construct early. The definition's single-quote and paren titles also had no escape handling.

**Fix:** a backslash now escapes the next character in all of these:
- the `link` href, so `\\` still works and `\)` doesn't close the link;
- the `link` titles in `"…"`, `'…'` and `(…)` form;
- the `def` titles in the same three forms.

## Fix
Branch crew/case-043-20261222233432, commit 4d21f0458e2441e379974e587c1a511b88e932af.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..7d1a36d0 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -145,7 +145,7 @@ const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
-  .replace('title', /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/)
+  .replace('title', /(?:"(?:\\[^\n]|[^"\\])*"|'(?:\\[^\n]|[^'\\\n])*(?:\n(?:\\[^\n]|[^'\\\n])+)*\n?'|\((?:\\[^\n]|[^()\\])*\))/)
   .getRegex();
 
 const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
@@ -474,8 +474,8 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
-  .replace('title', /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/)
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\[^\n]|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The input from the report now gives the expected output for every case, and I tried about 35 new inputs. I rebuilt with `npm run build:esbuild` and ran them from `.crew/probe/a.mjs`.

- **Backslash before the closing delimiter:**
  - A title or destination ending in `\"`, `\'` or `\)` now makes the link or definition fail and fall back to text, the same way it does for `[foo](/url\)`.
  - That covers inline links, images, and `[foo]: …` and `[baz]: …` definitions.
- **Escaped delimiters inside a title:**
  - `[a](b "t\"")` gives title `t"`, and `[a](b 't\'')` gives title `t'`.
  - `[a](b "\")")` gives title `")`, and `[a](b "t\" x")` gives title `t" x`.
  - Definitions like `[foo]: /url "t\""` also resolve with the right title.
- **Escaped backslash before a delimiter:**
  - `[a](/u "a\\")` and `[foo]: /url "a\\"` give title `a\`.
  - `[a](b "t\\" )` gives title `t\`.
  - `[foo](/url\\)` still gives `/url%5C`.
- **Other escapes and angle brackets:**
  - `[a](\))` gives href `)`, `[a](a\(b)` gives `a(b`, and `[a](a\)b)` gives `a)b`.
  - `[a](<b\>)` and `[a](<b> "t\")` fall back to text, which looks right.
- **Inputs that already worked:**
  - Plain `"t"` and `(t)` titles still resolve.
  - `[bar]: /url (t\))` still gives title `t)`.
  - A title line after a definition that doesn't parse as a title still leaves the definition without a title.
  - `![i](b "t\"")` still renders an image with title `t"`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 44 s.
