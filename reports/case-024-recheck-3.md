# Report: case-024

Run: case-024-20261223081305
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
expected: "<h1><a href=\"http://example.com\">http://example.com</a></h1>\n<h2><a href=\"mailto:user@example.com\">user@example.com</a></h2>\n<h1>foo\n<span></h1>\n<p>foo</p>\n<div>\n===\n"
actual:   "<p><a href=\"http://example.com\">http://example.com</a>\n===</p>\n<p><a href=\"mailto:user@example.com\">user@example.com</a></p>\n<hr>\n<p>foo\n<span>\n===</p>\n<p>foo</p>\n<div>\n===\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 6b585065fc; older ones cannot be built).

## Cause
The repro now passes and the full spec and unit suites pass (2015 spec, 243 unit). Lint is clean. I didn't run `test:types`, `test:recheck` or the UMD/CJS tests.

**Cause:** The setext-heading regex (`lheading` in `src/rules.ts`) excluded any line matching `<[^\n>]+>\n`, which it treated as "block HTML can interrupt". That pattern also matches autolinks like `<http://example.com>`, `<user@example.com>` and inline tags like `<span>`. So those lines were never treated as heading text. They became paragraphs, or the underline became a thematic break.

**Fix:** The exclusion in both `lheading` and `lheadingGfm` now uses the real CommonMark block-HTML start conditions. That is the same pattern the paragraph rule uses, so `<div>` still blocks a heading but `<span>` and autolinks no longer do.

To make that work I did two supporting things:
- I moved `_tag` above its first use in `src/rules.ts`.
- I moved the `html` replacement after the table replacement in the `lheading` rules, so the tag list isn't mangled by the `table` placeholder.

In the pedantic paragraph rule I moved `.replace('lheading', lheading)` to the end. The new `lheading` text contains placeholder words like `blockquote`, and the following replaces were hitting them.

The bug is fixed. The chained check `npm run build:esbuild && npm run test:specs && npm run test:unit && npm run lint` exited 0 with no pipe, after the last change. The earlier failures in that chain came from the pedantic-paragraph bug in my first version, which I fixed afterwards. `node .crew/repro.mjs` printed PASS after the last code change. I did not run `test:types`, `test:recheck` or the UMD/CJS tests.

**Fix:** `lheading` and `lheadingGfm` now use the real CommonMark block-H

## Fix
Branch crew/case-024-20261223081305, commit f44c4715f35d282ea7df12607847a5e3c92b2127.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..cba5dca3 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -126,6 +126,13 @@ const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+const _lhtml = ' {0,3}(?:</?(?:' + _tag + ')(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)';
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
@@ -137,8 +144,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, _lhtml) // block html can interrupt
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +154,8 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, _lhtml) // block html can interrupt
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +172,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
   .replace(/bull/g, bullet)
   .getRegex();
 
-const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
-  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
-  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
-  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
-  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
-  + '|tr|track|ul';
 const _comment = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
 const html = edit(
   '^ {0,3}(?:' // optional indentation
@@ -293,13 +294,13 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
   paragraph: edit(_paragraph)
     .replace('hr', hr)
     .replace('heading', ' *#{1,6} *[^\n]')
-    .replace('lheading', lheading)
     .replace('|table', '')
     .replace('blockquote', ' {0,3}>')
     .replace('|fences', '')
     .replace('|list', '')
     .replace('|html', '')
     .replace('|tag', '')
+    .replace('lheading', lheading) // last: lheading contains placeholder words
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

The fix held against everything I tried. I built with `npm run build:esbuild` and ran `.crew/probe/a.mjs`, which has 22 inputs, each with `gfm` on and off. I only looked at the output by eye; I didn't diff it against a reference parser. 60 lines of output were dropped from the display, so I only saw the full results for some of the cases. The `gfm: true` results for `</span>` and later were dropped, and so were the `gfm: false` results before `<b>x</b>`.

- **Reported input:** the output matches the expected HTML exactly. The autolink headings, `foo\n<span>\n===` as an h1, and the `<div>` case staying a paragraph plus an HTML block all come out right.
- **Inline HTML before a setext underline:** `<b>x</b>\n===` gives an h1, and `<b>x</b>\n---` gives an h2. `foo\n<span>\n---` gives an h2. `a <b\n===` gives an h1 with `&lt;b`, and `<>\n===` gives an h1 with `&lt;&gt;`.
- **HTML blocks that should stay blocks:** these all stay HTML blocks followed by literal `===` or `---`:
  - a lone `<span>`, `<a href="x">`, `<custom-el>`, `</span>` or `<p>` line, with or without a following text line
  - `<pre>`, `<script>`, `<!--` and `<?php`
- **Comment interrupting a paragraph:** `foo\n<!-- c -->\n===` gives a paragraph, the comment, then `<p>===</p>`. That matches CommonMark.
- **Blank line before the underline:** `<span>x\n\n===` gives a paragraph plus a literal `===` paragraph.
- **Containers:** blockquote and list item containing `<span>\n===` keep the `===` as literal text.

I didn't find any input that gives a wrong output.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 132 s.
