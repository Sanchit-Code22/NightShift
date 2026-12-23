# Report: case-021

Run: case-021-20261223164109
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
The bug is fixed. `node .crew/repro.mjs` now passes, the spec tests pass (2023, 0 failures), and the unit tests pass (251, 0 failures). I didn't run lint, the type check or the other `npm test` steps.

**Cause:** two regexes in `src/rules.ts` treated an unterminated or malformed `<...>` link destination as a plain destination.
- **Inline link `href`:** the `<…>` form didn't match `<b<c>`, so the `[^ \t\n\x00-\x1f]+` fallback took the whole `<b<c>` string as the href. The same happened for `<b>c>` and `<b>>`.
- **Reference definition `def`:** `<.*?>` accepted `<x<y>`, which made `[r]: <x<y>` a definition.

**Fix:**
- **Inline `href`:** the `<…>` form now allows an empty `<>`, and the fallback has a `(?!<)` lookahead so it can't start with `<`.
- **`def`:** the destination alternative is now `<(?:\\.|[^\n<>\\])*>`, the same bracket form the inline link uses.

My first attempt used `+` instead of `*` in the inline `href`. That broke the CommonMark case `[link](<>)` (example 486), so I switched to `*`.

The fix is in and checked. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. `node .crew/repro.mjs` also passes.

I didn't run lint or the type check.

The change is two regex edits in `src/rules.ts`:
- **Inline link `href`:** a destination that starts with `<` must now be a well-formed `<…>`, so `[a](<b<c>)`, `[a](<b>c>)` and `[a](<b>>)` are no longer links.
- **Reference definition `def`:** the `<…>` destination is now strict, so `[r]: <x<y>` is no longer a definition.

Empty `<>` is still a valid destination.

## Fix
Branch crew/case-021-20261223164109, commit ac06e30e30b49b2be1db2aa5b81938f45bf39a3c.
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

The fix doesn't match the expected output, so I'm calling it broken. The mismatch is escaping on two lines. I ran the exact input with `{"silent":true}` after `npm run build:esbuild`.

**Actual output**
```
<p>[a](&lt;b<c>)</p>
<p>[a](<b>c&gt;)</p>
<p>[a](<b>&gt;)</p>
<p>![i](&lt;x<y>)</p>
<p><a href="b%3Cc" title="t">a</a></p>
<p>[r]: &lt;x<y></p>
<p>[r]</p>
```

**What matches and what doesn't**
- Lines 2, 3, 5 and 7 match the expected output.
- Lines 1, 4 and 6 differ. I emit `&lt;` where the expected output has `&amp;lt;`: `[a](&lt;b<c>)`, `![i](&lt;x<y>)` and `[r]: &lt;x<y>`.
- Compared as HTML, the text node differs: mine is `(<` and the expected is the literal `(&lt;`. The `<b<c>` and `<x<y>` parts parse as a tag in both outputs.
- The expected value looks like a double-escape. I did not check whether that is intended or an artifact of how the expected output was produced. I only compared the strings.
- The `{"silent":true}` check is `o.includes('&amp;lt;')` returning false (`.crew/probe/b.mjs`).

**Edge cases that held up**
These all look sane and none showed a regression:
- `<b c>` and `<>` destinations.
- `\<` and `\>` escapes inside angle brackets.
- Reference definitions with a title.
- A newline inside `<...>`, which is left as plain text.
- `gfm:false`.
- Pedantic mode, which still links `[a](<b<c>)` to `b%3Cc`. That is arguably fine.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` (with `[r]`) give `&lt;` where `&amp;lt;` is expected.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 79 s.
