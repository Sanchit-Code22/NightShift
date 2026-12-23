# Report: case-043

Run: case-043-20261223141007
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
The bug is fixed. `npm run test:lint` still fails, but not because of my change.

**What I changed:** three regexes in `src/rules.ts`. A backslash now escapes the next character in link titles and in reference-definition titles, so `\"`, `\'` and `\)` no longer end the title. In an unquoted link href, a backslash before punctuation now stays part of the href instead of letting the `)` close the link.

**What the checks show:**
- **Repro:** after `npm run build:esbuild`, `node .crew/repro.mjs` exits 0.
- **Tests:** `npm run test:specs` passes all 1959 tests, and `npm run test:unit` passes all 221.
- **ReDoS scan:** `npm run test:recheck` exits 0, but it writes its results to `vuln.js`, which I didn't read. Treat the scan as run, not as a clean result.
- **Lint:** it reports one error, at `.crew/repro.mjs` line 27 (`@stylistic/space-before-function-paren`). That file is a test fixture I was told not to change, and `git status` shows `src/rules.ts` is the only file I modified. I left the error alone.

## Fix
Branch crew/case-043-20261223141007, commit ca0a96c9e6c1f8f00bba956518d33636ab4eae1f.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..8a8eb6f4 100644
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
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\[!-\/:-@\[-`{-~]|\\(?![!-\/:-@\[-`{-~])|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran the probe in `.crew/probe/a.mjs`, which covers all 13 given inputs and 11 new ones.

- **Given inputs:** all 13 now match the expected output.
- **New inputs:** the output matched CommonMark behaviour for each of these:
  - `[a](b "t\"x")` gives title `t"x`.
  - `[a](b "t\\")` gives title `t\`, so an escaped backslash still works.
  - `[a](b "x\" y")` gives title `x" y`.
  - `[a](b "t\")x")` gives title `t")x`.
  - `[a](b "t\\\")` stays plain text, which is correct because the final quote is escaped.
  - `[a](/u\) "t")` gives href `/u)` with title `t`.
  - `[a](b\ "t")` gives href `b%5C` with title `t`.
  - `[a](b (t\\))` gives title `t\`.
  - `[a](<b\> "t")` stays plain text, which is correct because the escaped `>` leaves the destination unclosed.
  - `[foo]: /url "a\"b"` followed by `[foo]` links with title `a"b`.
  - `[foo]: /url "t\\"` followed by `[foo]` links with title `t\`.

I didn't run the repo's test suite or other test commands, and I changed no files apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
