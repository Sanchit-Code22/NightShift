# Report: case-043

Run: case-043-20261222190756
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
Fixed. `.crew/repro.mjs` now exits 0, and the spec tests, unit tests and `test:recheck` all pass. I didn't run lint, the type check or the rest of the `npm test` suite.

**Cause:** the link and definition regexes in `src/rules.ts` didn't handle backslash escapes properly.
- The title patterns used `\\"?`, `\\'?` and `\\\)?`, which let a lone backslash match. `"t\"` therefore closed at the escaped quote.
- The unbracketed link destination was `[^ \t\n\x00-\x1f]+`, which let `/url\)` match with `\` as part of the href and `)` as the closer.
- The definition title patterns had the same problems: the single-quoted form had no escape handling at all, and the parenthesised form `\([^()]*\)` rejected an escaped `\)`.

**Fix:**
- **Link titles and definition titles:** all three delimiter forms now treat a backslash plus any character as one unit (`\\[\s\S]|[^<delim>\\]`). An escaped delimiter no longer closes the title.
- **Link destination:** a backslash must now pair with the next non-whitespace character. A backslash before whitespace can still stand alone, so `\ ` keeps its old behaviour.

The change only touches the `link` and `def` regexes in `src/rules.ts`.

## Fix
Branch crew/case-043-20261222190756, commit 5be78a01314e3f1b7a88d1f9ee516636bb85977c.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..61c13ec0 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -145,7 +145,7 @@ const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
-  .replace('title', /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/)
+  .replace('title', /(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[^\n]|[^'\n\\])*(?:\n(?:\\[^\n]|[^'\n\\])+)*\n?'|\((?:\\[\s\S]|[^()\\])*\))/)
   .getRegex();
 
 const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
@@ -474,8 +474,8 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
-  .replace('title', /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/)
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\[^\s\x00-\x1f]|\\(?=\s)|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

The fix holds. I built with `npm run build:esbuild` and ran 28 inputs through `.crew/probe/a.mjs`. All 13 reported cases match the expected output exactly.

I also tried 15 new inputs, and each gave the output I'd expect from CommonMark:
- **Escaped closer inside a title:** `[a](b "t\"")` gives `title="t&quot;"`. `[a](b "t\" x")` gives `title="t&quot; x"`. `[a](b "x\"y")` gives `title="x&quot;y"`.
- **Escaped backslash before the closing quote:** `[a](b "t\\")` and the same input with a trailing space both give `title="t\"`.
- **Escaped paren and backslash in the destination:** `[a](/u\) "t")` gives `href="/u)"` with the title kept. `[a](b\ "x")` gives `href="b%5C"`.
- **Angle-bracket destination:** `[a](<b> "t\")` stays as text.
- **Reference definitions with an escaped closing delimiter:** `[foo]: /url "t\""` followed by `[foo]` gives a link with `title="t&quot;"`. `[foo]: /url "t\\"` followed by `[foo]` gives a link with `title="t\"`.
- **Angle-bracket reference destination:** `[foo]: <a b> "t"` followed by `[foo]` still gives `href="a%20b"`.
- **Neighbouring links:** a broken link followed by a valid one in the same paragraph, and a broken one before a valid one on the same line, both parse correctly. `![a](b "t\")` stays as text.
- **Multi-line title:** `[a](b "t\"` followed by a line `"u")` stays as text.

No regressions in the existing behaviour I checked.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
