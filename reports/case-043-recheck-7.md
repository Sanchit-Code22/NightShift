# Report: case-043

Run: case-043-20261223154259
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
Fixed. `.crew/repro.mjs` now passes, and all 1959 spec tests pass.

**Cause:** the regexes for link destinations and titles in `src/rules.ts` didn't treat a backslash as an escape.
- The link destination (`href`) accepted a trailing `\` followed by `)`.
- The titles (`"…"`, `'…'`, `(…)`) accepted a lone `\` as the last character before the closing delimiter.
- The `'…'` and `(…)` titles in reference definitions had the same problem.

**Fix:** all three patterns now consume `\` plus the next character as one escape unit, so `\)` and `\"` can't close a destination or title. The changes are in `link` (`href` and `title`) and `def` (`title`).

I ran the spec suite and the repro. The unit-test command printed no pass/fail summary, so I can't confirm the unit tests passed. I didn't run lint, types or `npm run test:recheck` (the ReDoS scan).

The standalone check passed: `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec and unit suites both pass with the fix. That replaces my earlier caveat about the unit tests. I still haven't run lint, types or the ReDoS scan (`npm run test:recheck`).

## Fix
Branch crew/case-043-20261223154259, commit e4ad8c21a882102c54c012a3778797a6630215d9.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..2fd916fc 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -145,7 +145,7 @@ const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
-  .replace('title', /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/)
+  .replace('title', /(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\n])*(?:\n(?:\\.|[^'\\\n])+)*\n?'|\((?:\\.|[^()\\])*\))/)
   .getRegex();
 
 const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
@@ -474,8 +474,8 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
-  .replace('title', /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/)
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\.|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

The fix holds. I ran 30 inputs with `silent: true` after `npm run build:esbuild`. The script is `.crew/probe/a.mjs`.

- **Reported cases:** all 12 match the expected output exactly. That covers the link, image, title and reference-definition cases.
- **Escaped closers, new inputs:**
  - `[a](b "t\"x")` gives `title="t&quot;x"`.
  - `[a](b 't\'x')` and `[a](b (t\)x))` also keep the escaped character inside the title.
  - `[foo]: /url 'a\'b'` and `[foo]: /url "t\"x"` define the reference with the full title.
- **Escaped backslash before the closer:**
  - `[a](b "t\\")` gives a link with `title="t\"`, which is correct.
  - `[foo]: /url "t\\"` also defines the reference with `title="t\"`.
  - `[a](b "t\\\")` stays plain text, which is correct.
- **Escaped paren in the destination:** `[a](b\) "t")` gives `href="b)"` with `title="t"`.
- **Inputs that worked before the fix:**
  - Plain titles with `"`, `(` and `)` quoting still work.
  - `[a](/url\\)` gives `href="/url%5C"`.
  - `[link](foo)\)` renders the trailing `)` as text after the link.
- **Edge cases:**
  - A title on its own line, `[foo]: /url\n"t\"`, gives definition `[foo]: /url` plus the paragraph `"t\"`, which is correct.
  - `[a](<b\>)` stays plain text, which is correct.
  - Trailing whitespace after an escaped closer, as in `[a]( b "t\"   )`, stays plain text, which is correct.

I found no wrong outputs.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 58 s.
