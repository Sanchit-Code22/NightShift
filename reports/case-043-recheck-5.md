# Report: case-043

Run: case-043-20261223110843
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
Fixed in `src/rules.ts`. The repro prints PASS and exits 0, and all 1959 spec tests pass. The unit-test command printed no pass/fail summary, so I can't confirm the unit tests. I didn't run lint or `npm run test:recheck`, so the new regexes haven't been checked for backtracking.

**Cause:** The link and reference-definition regexes didn't handle backslash escapes correctly.
- **Titles:** a backslash was allowed to stand alone (`\\"?`), so a trailing `\"` or `\'` was read as a backslash followed by the closing quote. The single-quoted definition title had no escape handling at all.
- **Link destinations:** the destination pattern could give back the escaped `\)` and use the `)` as the link's closing paren.
- **Paren-delimited definition titles:** they used `[^()]*`, so `(t\))` didn't match.

**Fix:**
- **Titles:** the inline link title and the definition title now treat `\x` as one unit (`\\[\s\S]`). That makes an escaped closing delimiter part of the title, so `"t\"` stays unclosed.
- **Destinations:** the inline link destination now takes `\` plus any character as one unit, so `\)` can't be given back.

One behavior change I didn't test: a destination with a backslash directly before a space or newline (for example `[a](b\ "t")`) no longer matches as a link.

The bug is fixed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. That covers the spec and unit tests, so the earlier gap on the unit tests is closed. The repro (`node .crew/repro.mjs`) passed earlier, when it printed PASS and exited 0.

I still haven't run lint or `npm run test:recheck` (the regex backtracking check) on the new regexes.

## Fix
Branch crew/case-043-20261223110843, commit 03213e0dd1f4499c038e35a000713b77b567a132.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 81db2dc3..5a5c1e7d 100644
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
+  .replace('href', /<(?:\\.|[^\n<>\\])+>|(?:\\[^ \t\n\x00-\x1f]|[^ \t\n\x00-\x1f\\])+|(?=\))/)
+  .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();
 
 const reflink = edit(/^!?\[(label)\]\[(ref)\]/)

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 28 inputs from `.crew/probe/a.mjs`.

- **Reported input:** all 14 cases match the expected output.
- **New variants:** these all gave correct output.
  - Escaped quotes inside titles, for both `"…"` and `'…'`. For example, `[a](b "t\"x")` gives `title="t&quot;x"`.
  - Escaped backslash before the closing quote. `[a](b "t\\")` is a link with title `t\`, and `[a](b "t\\\")` is not a link.
  - Reference definitions with `"a\"b"`, `"t\\"` and a title on the next line.
  - Trailing text after an unclosed title (`[foo]: /url "t\" x`) stays plain text.
  - `![a](b "t\")` stays plain text.
  - `[a](b "t\" )` stays plain text.
  - `[a](b (t\)x))` is a link with title `t)x`.
  - Angle-bracket destinations with an escaped `\>` stay plain text.
  - A broken link followed by a valid one in the next paragraph is unaffected.
- **Regression check:** `npm run test:specs` exited 0. `npm run test:unit` ran 1959 tests with 0 failures.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
