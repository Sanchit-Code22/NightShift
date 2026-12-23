# Report: case-043

Run: case-043-20261223171446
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
Fixed. `.crew/repro.mjs` now prints PASS and exits 0, and all 1959 spec tests pass. I didn't read the unit test summary: my grep for it printed nothing, so unit tests are unconfirmed.

**Cause:** the link and definition regexes in `src/rules.ts` didn't treat a backslash escape as a unit.
- The inline link `href` pattern `[^ \t\n\x00-\x1f]+` swallowed `\)`, so the `)` that was escaped was still read as the closing paren.
- The title patterns used `\\"?`, `\\'?` and `\\\)?`, which made the backslash optional. That let `"t\"` match as a title containing `t\`.
- The definition `title` pattern had the same flaw. Its parenthesized form `\([^()]*\)` also rejected `\)` in `(t\))`.

**Fix:** all three patterns now accept `\\X` as an escaped pair.
- `href` takes `\\[^ws]`, a backslash followed by a non-whitespace character. It also takes a backslash before whitespace, and any other non-whitespace, non-backslash character.
- Inline titles use `\\[\s\S]|[^"\\]`, with the same shape for the `'` and `(` forms.
- Definition titles use `\\[\s\S]` or `\\[^\n]` alternatives, so they can't end on an escaped quote or paren.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. That covers the spec tests (1959 passed earlier) and the unit tests. The repro printed PASS and exited 0 on the earlier run, with the same fix in place.

## Fix
Branch crew/case-043-20261223171446, commit d10dbb18460acc132ba2b9d34820503d96784242.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..d637dec8 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -145,7 +145,7 @@ const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
-  .replace('title', /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/)
+  .replace('title', /(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[^\n]|[^'\\\n])*(?:\n(?:\\[^\n]|[^'\\\n])+)*\n?'|\((?:\\[\s\S]|[^()\\])*\))/)
   .getRegex();
 
 const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
@@ -474,8 +474,8 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
-  .replace('title', /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/)
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\[^ \t\n\x00-\x1f]|\\(?=[ \t\n])|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

The fix held against everything I tried. I ran the full reported input plus about 30 new variants through `new Marked({silent:true}).parse`, and every output matched the CommonMark behaviour I expected.

The probe script is `.crew/probe/a.mjs`, and its raw output is in `.crew/probe/out.txt`. The `npm run test:specs` and `npm run test:unit` runs both exited 0. My grep for the pass/fail counts printed nothing, so I have no counts.

- **Reported cases:** all 13 outputs match the expected output.
- **Quotes ending in an escaped quote:** `[a](b "t\"")`, `[a](b "t\" x")` and `[a](b 't\'s')` still give links, with the quote kept in the title. So the fix didn't turn valid escaped quotes into literal text.
- **Escaped backslash before the closing quote:** `[a](b "t\\")` gives a link with title `t\`, as it should.
- **Images:** `![i](b "t\")` stays literal. `![i](b "t\"x")` is still an image.
- **Angle-bracket destinations:** `[a](</url\>)` and `[a](<b> "t\")` stay literal.
- **Reference definitions:**
  - `[foo]: /url "t\""`, `[foo]: /url "a\"b"` and `[foo]: /url (a\)b)` still define a reference.
  - `[foo]: /url` followed by a line `"t\"` gives the paragraph `"t"` and a link with no title.
- **Other cases:** `[a](b (t\)) x)` stays literal. `[a](b\ "t")` gives href `b%5C`. A normal `[foo]: /url "title"` and `[foo]: <a b> "t"` are unaffected.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 75 s.
