# Report: case-021

Run: case-021-20261222230431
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
Fixed. `.crew/repro.mjs` now passes. The spec tests pass (2023 of 2023). The unit-test command printed nothing I could read, so I can't confirm it passed. I didn't run lint or the type check.

**Cause:** Both rules in `src/rules.ts` accepted a `<` inside an angle-bracketed link destination.
- **Inline link:** the `href` alternation tried `<(?:…)+>` first. For `<b<c>`, `<b>c>` and `<b>>`, that alternative failed. The unbracketed alternative `[^ \t\n…]+` then took the whole `<…` run as the URL. CommonMark says a `<…>` destination can't contain `<` or an unescaped `>`, so these should be plain text.
- **Reference definition:** the `def` rule used `<.*?>`, which accepted `<x<y>`.

**Fix** (two edits in `src/rules.ts`):
- **Inline link `href`:** the unbracketed alternative can no longer start with `<` (`(?!<)`). The bracketed alternative now uses `*` so `<>` still gives an empty href.
- **`def`:** the bracketed destination is now `<(?:\\.|[^\n<>\\])*>`, the same character class the inline link uses.

An escaped `<` inside brackets, as in `[a](<b\<c> "t")`, still links.

The build, spec tests and unit tests now pass. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. I didn't run lint or the type check.

The fix is unchanged from my earlier answer: the two regex edits in `src/rules.ts`.

## Fix
Branch crew/case-021-20261222230431, commit 7cc4662374fb7bef60edfb2819face35871f9524.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 46e95143..6447eb2b 100644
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
+  .replace('href', /<(?:\\.|[^\n<>\\])*>|(?!<)[^ \t\n\x00-\x1f]+|(?=\))/)
   // Same as the definition title: the escaped character is not the closer.
   .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();

```

## Second opinion
Verdict: BROKEN

The fix does not match the expected output. The `<` that follows `(` or `: ` is rendered as `&lt;`, but the expected output has `&amp;lt;`.

I built with `npm run build:esbuild` and ran `.crew/probe/p.mjs` on the exact input with `{silent:true}`. The probe file is the only file I added.

Where the output differs from the expected, compared as HTML:

| Input | Expected | Actual |
|---|---|---|
| `[a](<b<c>)` | `<p>[a](&amp;lt;b<c>)</p>` | `<p>[a](&lt;b<c>)</p>` |
| `![i](<x<y>)` | `<p>![i](&amp;lt;x<y>)</p>` | `<p>![i](&lt;x<y>)</p>` |
| `[r]: <x<y>` | `<p>[r]: &amp;lt;x<y></p>` | `<p>[r]: &lt;x<y></p>` |

When parsed as HTML, the expected text is the literal characters `&lt;`. The actual text is a bare `<`. These are different text nodes, so all three fail the comparison.

The other four blocks match the expected output:
- `[a](<b>c>)`
- `[a](<b>>)`
- `[a](<b\<c> "t")`
- the final `[r]`

Related inputs I tried:
- `[a](<b<c> "t")` gives `[a](&lt;b<c> &quot;t&quot;)`, with the same single-escaped `&lt;`.
- `[r]: <x<y> "t"` gives `[r]: &lt;x<y> &quot;t&quot;`, with the same single-escaped `&lt;`.
- `[a](<b>)[c](<d<e>)` gives `<a href="b">a</a>[c](&lt;d<e>)`, with the same single-escaped `&lt;`.
- These inputs still work: `[a](<b c>)`, `[a](<>)`, `[a](<b\>c>)`, `![i](<x y>)`, `[r]: <x y>`.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` (with `[r]`) give `&lt;` where `&amp;lt;` is expected.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
