# Report: case-021

Run: case-021-20261223065425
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
The repro now passes, and so do the spec tests (2023) and the unit tests (251). I didn't run lint, the type check or the recheck regex scan.

**Cause:** Two regexes in `src/rules.ts` accepted malformed angle-bracket destinations.
- **Inline links:** the `href` pattern in `link` is `<…>` or an unbracketed run. When the `<…>` form failed, as in `<b<c>)` and `<b>c>)`, it fell back to the unbracketed form, which could start with `<`. That made them valid links.
- **Link reference definitions:** the `def` rule used `<.*?>`, so `[r]: <x<y>` was accepted as a definition.

**Fix:**
- **Inline links:** the unbracketed alternative can no longer start with `<`.
- **Link reference definitions:** the bracketed form in `def` now matches `<(?:\\.|[^\n<>\\])*>`, so it can't contain an unescaped `<` or `>`.
- **Empty destination:** I also changed the bracketed `href` form from `+` to `*`, so `[link](<>)` is still a link. The first attempt broke that spec example (example 486).

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit`, run as one command with no pipe, exited 0. `node .crew/repro.mjs` also passed earlier. I didn't run lint or the type check.

The cause and fix are as in my earlier answer. Both changes are in `src/rules.ts`. The `link` href pattern no longer lets an unbracketed destination start with `<`, and the `def` rule now rejects `<` and `>` inside a bracketed destination.

## Fix
Branch crew/case-021-20261223065425, commit 1d08ae5f9c5a9807d8a8fdfc4041597ba185e16c.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 46e95143..9e6e100d 100644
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
+  .replace('href', /<(?:\\.|[^\n<>\\])*>|[^ \t\n\x00-\x1f<][^ \t\n\x00-\x1f]*|(?=\))/)
   // Same as the definition title: the escaped character is not the closer.
   .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();

```

## Second opinion
Verdict: BROKEN

The fix doesn't match the expected output, so I'm calling it broken.

I ran the exact input with `{"silent":true}` after a fresh `npm run build:esbuild`. I saw no source diff in `git diff -- src`, so the fix may already be committed.

- **Matches expected:** the inputs `[a](<b>c>)`, `[a](<b>>)`, `[a](<b\<c> "t")` and the trailing `[r]` paragraph.
- **Doesn't match:** three cases where the literal `<b` or `<x` is escaped once, but the expected output escapes it twice.
  - `[a](<b<c>)` gives `<p>[a](&lt;b<c>)</p>`, but expected is `<p>[a](&amp;lt;b<c>)</p>`.
  - `![i](<x<y>)` gives `<p>![i](&lt;x<y>)</p>`, but expected is `<p>![i](&amp;lt;x<y>)</p>`.
  - `[r]: <x<y>` gives `<p>[r]: &lt;x<y></p>`, but expected is `<p>[r]: &amp;lt;x<y></p>`.
  - Compared as HTML, `&lt;` renders as `<` and `&amp;lt;` renders as the literal text `&lt;`, so these are real differences.

The links themselves are no longer produced. The remaining difference is the `&lt;` versus `&amp;lt;` escaping on those three outputs. The expected output looks like a double-escape quirk, which may be intentional for this task.

The variants I tried gave sensible output:
- `[a](<b<c> "t")` and `[a](<b>c> "t")` stay as text.
- `[a](<b c>)`, `[a](<>)` and `[a](<b>)` still link.
- `[r]: <x>` followed by `[r]` still resolves.
- `[a](<b\>c>)` links with `href="b%3Ec"`.

The probe scripts are `.crew/probe/p.mjs` and `.crew/probe/q.mjs`.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` + `[r]` output `&lt;` where `&amp;lt;` is expected.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
