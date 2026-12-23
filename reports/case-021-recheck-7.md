# Report: case-021

Run: case-021-20261223150916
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
expected: "<p>[a](&lt;b<c>)</p>\n<p>[a](<b>c&gt;)</p>\n<p>[a](<b>&gt;)</p>\n<p>![i](&lt;x<y>)</p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p>[r]: &lt;x<y></p>\n<p>[r]</p>\n"
actual:   "<p><a href=\"b%3Cc\">a</a></p>\n<p><a href=\"b%3Ec\">a</a></p>\n<p><a href=\"b%3E\">a</a></p>\n<p><img src=\"x%3Cy\" alt=\"i\"></p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p><a href=\"x%3Cy\">r</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1a5b124c0c; older ones cannot be built).

## Cause
**Cause:** In `src/rules.ts`, the inline link `href` rule had a fallback alternative that accepted any run of non-space characters, including ones starting with `<`. A malformed angle-bracket destination like `<b<c>` or `<b>c>` therefore matched as a bare URL. The reference-definition rule had the same problem, because its `<.*?>` alternative allowed a `<` inside the brackets.

**Fix:**
- **Link href:** the fallback alternative can no longer start with `<`. The `<...>` alternative still allows an empty `<>`.
- **Definition href:** the alternative is now `<(?:\\.|[^\n<>\\])*>`, so a `<` or `>` inside the brackets (unless backslash-escaped) no longer matches.

`node .crew/repro.mjs` exits 0 after `npm run build:esbuild`. The spec tests (2023 pass) and unit tests (251 pass) have no failures. I didn't run lint, the type check or `test:recheck`.

## Fix
Branch crew/case-021-20261223150916, commit 7a58d2c68847657834d663a9c64c53018e9a528f.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 46e95143..fb927ec9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -163,7 +163,7 @@ const lheadingGfm = edit(lheadingCore)
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
-const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
+const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
   // An escaped delimiter is part of the title, so a backslash must consume the
   // next character. An optional closer (`\"?`) lets that character backtrack
@@ -488,7 +488,7 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
+  .replace('href', /<(?:\\.|[^\n<>\\])*>|[^< \t\n\x00-\x1f][^ \t\n\x00-\x1f]*|(?=\))/)
   // Same as the definition title: the escaped character is not the closer.
   .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();

```

## Second opinion
Verdict: BROKEN

The fix doesn't produce the expected output for the exact input, so I could not make it hold. Three of the seven blocks differ from the expected output.

I rebuilt with `npm run build:esbuild` and ran the exact input with `{silent:true}` (`.crew/probe/b.mjs`).

**Wrong output.** These three blocks have `&lt;` where the expected output has `&amp;lt;`:
- `[a](<b<c>)` gives `<p>[a](&lt;b<c>)</p>`. Expected: `<p>[a](&amp;lt;b<c>)</p>`.
- `![i](<x<y>)` gives `<p>![i](&lt;x<y>)</p>`. Expected: `<p>![i](&amp;lt;x<y>)</p>`.
- `[r]: <x<y>` gives `<p>[r]: &lt;x<y></p>`. Expected: `<p>[r]: &amp;lt;x<y></p>`.

Compared as HTML, the expected text contains a literal `&lt;`, while the actual text contains `<`. The fix escapes the leading `<` once, but the expected output escapes it twice.

**Matching output.** `[a](<b>c>)`, `[a](<b>>)`, `[a](<b\<c> "t")` and `[r]` all match.

**Other inputs.** I also ran about 25 other inputs in `.crew/probe/a.mjs`, with `{silent:true}` and default options, and found nothing else wrong. They covered:
- links with spaces, empty destinations, escaped `\>`, a newline inside `<>`, unclosed `<b`, and titles;
- reference definitions with `<...>`, and parenthesis cases.

VERDICT: BROKEN
- `[a](<b<c>)`
- `![i](<x<y>)`
- `[r]: <x<y>` followed by `[r]`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
