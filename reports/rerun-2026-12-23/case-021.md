# Report: case-021

Run: case-021-20261222215003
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
**Cause:** In `src/rules.ts`, the inline link regex's href had a fallback branch, `[^ \t\n\x00-\x1f]+`, that could start with `<`. When the angle-bracketed form failed, as in `<b<c>`, `<b>c>` or `<b>>`, the fallback took the whole `<…>` text as a bare destination and produced a link. The `def` regex had the same problem, because its `<.*?>` branch accepted `<x<y>`.

**Fix** (both in `src/rules.ts`):
- **Link href:** the bare-destination branch now starts with `(?!<)`. A destination that begins with `<` must therefore be a valid `<…>` form. That form is `<(?:\\.|[^\n<>\\])*>`, which allows an empty `<>` and escaped characters, so `<b\<c> "t"` still links.
- **Definitions:** the `<.*?>` branch now uses the same bracketed pattern, `<(?:\\.|[^\n<>\\])*>`.

`node .crew/repro.mjs` exits 0 and `npm run test:specs` passes (2023 tests, 0 failures). I ran `npm run test:unit` after the first edit, when it passed. I did not re-run it after the second edit, which only changed `+` to `*` in the link href. I didn't run lint or the type check.

The fix is in and the checks pass. The chained `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 on its own, after the last edit. Earlier, `node .crew/repro.mjs` printed "PASS: output is as expected" and exited 0.

The cause and the fix are as in my earlier answer. Both changes are in `src/rules.ts`: the link href no longer lets a bare destination start with `<`, and the definition regex now requires a well-formed `<…>`.

I didn't run lint (`npm run lint`) or the type check (`npm run test:types`).

## Fix
Branch crew/case-021-20261222215003, commit 5851e95c3d0687a6917402af087e92fb1255f72a.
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

The fix does not match the stated expected output. The exact input from the report, run through `new Marked({silent:true}).parse` after `npm run build:esbuild`, gives this:

```
<p>[a](&lt;b<c>)</p>
<p>[a](<b>c&gt;)</p>
<p>[a](<b>&gt;)</p>
<p>![i](&lt;x<y>)</p>
<p><a href="b%3Cc" title="t">a</a></p>
<p>[r]: &lt;x<y></p>
<p>[r]</p>
```

The structure is right in all seven blocks. The links for `<b<c>`, `<b>c>`, `<b>>`, `<x<y>` and the `[r]:` definition are now plain text, and `[a](<b\<c> "t")` is still a link.

**The mismatch.** In the first, fourth and sixth blocks the expected output has `&amp;lt;`, and the actual output has `&lt;`. Compared as HTML, the expected text shows a literal `&lt;` and the actual text shows `<`. These three blocks therefore differ.

The expected `&amp;lt;` looks like a double escape, so it may be an unintended quirk of the reference. I can't tell which side is right, and I didn't change any source files.

**Other inputs I tried.** None of these looked wrong:

| Input | Result |
|---|---|
| `[a](<b c>)` | link to `b%20c` |
| `[a](<b c> "t")` | link with title |
| `![i](<x y>)` | image |
| `[a](<>)` | empty href |
| `[a](<b>c)` | text |
| `[a](<b\>c>)` | link to `b%3Ec` |
| `[a](<b<c> "t")` | text |
| `[r]: <x y>` | working definition |
| `[r]: <x<y> "t"` | text |
| `[a](b<c)` | link |
| `[a](<b>  )` | link |
| `[a](<b\\>)` | link to `b%5C` |

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` followed by `[r]` give `&lt;` where the expected output has `&amp;lt;`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
