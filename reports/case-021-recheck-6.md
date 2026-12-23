# Report: case-021

Run: case-021-20261223133341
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
Fixed: the repro now prints PASS and exits 0, and all spec tests (2023) and unit tests (251) pass. I didn't run lint or the type checks.

**Cause:** Two regexes in `src/rules.ts` accepted a malformed `<...>` link destination.
- **Inline links:** the `href` pattern is `<…>` or a bare run of characters. When the angle form failed (as in `<b<c>` or `<b>c>`), the bare alternative matched anyway, because nothing stopped it starting with `<`.
- **Link reference definitions:** the `def` pattern used `<.*?>`, which let `<x<y>` through.

**Fix:**
- **Inline link regex:** a bare destination can no longer start with `<`, as CommonMark requires. The angle form now also allows empty `<>`, so example 486 still passes.
- **`def` regex:** the angle form is now `<(?:\\.|[^\n<>\\])*>`, which rejects `<` inside the brackets and keeps escapes like `\<`.

I fixed the bug in `src/rules.ts`. The combined command `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` ran on its own with the final code and exited 0, so build, spec tests, unit tests and the repro all pass. I didn't run lint or the type checks.

The earlier `test:specs` failure on CommonMark example 486 (`[link](<>)`) came from my first version of the fix. The final version allows empty `<>` and no longer fails there.

The inline link regex let a bare destination start with `<`, so `<b<c>` and `<b>c>` became links. The link reference definition regex accepted `<x<y>` the same way. Both now require a proper `<…>` form, with no `<` inside the brackets and escapes like `\<` still allowed.

## Fix
Branch crew/case-021-20261223133341, commit 016ababcb88717cf02066328c9022fcaa483f14b.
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

The fix does not match the expected output on the reported input.

The probe is `.crew/probe/a.mjs`, run against a fresh `npm run build:esbuild` build with `{silent:true}`. Three of the seven paragraphs in the expected output don't match:

| Input | Actual | Expected |
|---|---|---|
| `[a](<b<c>)` | `<p>[a](&lt;b<c>)</p>` | `<p>[a](&amp;lt;b<c>)</p>` |
| `![i](<x<y>)` | `<p>![i](&lt;x<y>)</p>` | `<p>![i](&amp;lt;x<y>)</p>` |
| `[r]: <x<y>` | `<p>[r]: &lt;x<y></p>` | `<p>[r]: &amp;lt;x<y></p>` |

The actual output uses `&lt;` where the expected output has `&amp;lt;`. Compared as HTML, the actual text node reads `<b` and the expected one reads `&lt;b`, so the text differs.

The other four paragraphs match: `[a](<b>c>)`, `[a](<b>>)`, `[a](<b\<c> "t")` and `[r]`. In the full input, `[r]` correctly stays plain text.

Other variants, all with `{silent:true}`:
- **Still working:** `<b c>`, `<>`, `<b>`, `<b> "t"`, `![i](<x y>)`, `<b\>c>` and a reference definition `[r]: <x y>` all give a normal link or image.
- **Left as text:** `[a](<b c)`, `[a](<<b>)`, `[a](<b\>)` and `[a](<b<c> "t")` all fall back to text, and none of them throws. In `[a](<b<c> "t")` the title is also escaped as `&quot;`.
- **Pedantic mode:** it still produces links for the bug inputs, for example `[a](<b>c>)` gives `href="b%3Ec"`. I treated that as out of scope.

`git status --short` showed no changes under `src/`, so I couldn't see the fix itself. Whether it is committed or missing, the output above doesn't match the expected HTML.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` (the last also followed by `[r]`) give `&lt;` where `&amp;lt;` is expected.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 82 s.
