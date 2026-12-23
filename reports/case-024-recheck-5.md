# Report: case-024

Run: case-024-20261223103932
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
`npm test` still exits 1, and the only failure is a lint error in `.crew/repro.mjs` line 27. That file is the task's repro harness, not part of my change. The same error shows up with my changes stashed, so it was already there. I left it alone, since the task says not to change tests or unrelated files.

Every other stage of `npm test` passes: the spec suite (2015 tests), the unit suite (243), the UMD and CJS checks, and the types check. `eslint src` is also clean. `node .crew/repro.mjs` exits 0.

The bug is fixed, but `npm run build:esbuild && npm test` still exits 1. The only failure is a lint error in `.crew/repro.mjs` line 27 (`space-before-function-paren`), and I didn't cause it.

- **Not from my change:** the same error appears with my changes stashed. `.crew/repro.mjs` is the task's repro harness, and the rules say not to change test files, so I left it alone.
- **Everything else passes:** the spec suite (2015 tests), the unit suite (243), the UMD and CJS checks, and the types check all pass. `eslint src` is clean, and `node .crew/repro.mjs` exits 0.

**Cause:** the setext-heading regex in `src/rules.ts` treated any `<...>` line as a block-HTML start. That wrongly blocked autolinks like `<http://example.com>` and inline tags like `<span>` from becoming headings.

**Fix:** I replaced that check with the HTML block starts that can interrupt a paragraph (CommonMark types 1–6). `foo\n<div>\n===` still isn't a heading. The new pattern contains words the regex builder replaces by name (`table`, `blockquote`). So I moved its replacement to the end of the lheading chains and the `lheading` replacement to the end of the pedantic paragraph chain.

## Fix
Branch crew/case-024-20261223103932, commit e304adb7a7f74d9b940cae0ac1fb1a493680df15.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..eca1af2c 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -129,6 +129,14 @@ const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+// html block starts that can interrupt a paragraph (types 1-6)
+const lheadingHtml = new RegExp(` {0,3}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i');
 const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -137,8 +145,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, lheadingHtml) // block html can interrupt
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +155,8 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, lheadingHtml) // block html can interrupt
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +173,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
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
@@ -293,13 +295,13 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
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
+    .replace('lheading', lheading) // last: lheading contains words replaced above
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran about 20 new inputs, each with `gfm` on and off, through `new Marked({silent:true})`. The probe script is `.crew/probe/a.mjs`.

- **Reported input:** the output matches the expected output exactly.
- **Autolink headings:** setext headings that start with an autolink come out correctly (`h1`/`h2`). That covers an autolink followed by more text, an autolink with trailing spaces, and the same inside a list item or blockquote.
- **Autolink forms:** `<mailto:a@b.c>` followed by `===` gives an `h1` with the correct `mailto:` link.
- **Cases that still behave as before:** these all gave plausible, spec-consistent output.
  - An unclosed `<http://a.com` gives an `h1` with the text escaped.
  - A blank line before `===` leaves `===` as a paragraph.
  - Autolink followed by `***` gives a paragraph and an `hr`.
  - Autolink followed by `+++` or an indented `    ===` stays a paragraph.
  - Autolink followed by a list gives a paragraph and a list.
- **HTML block handling:** a lone `<span>`, `<div>` or `<a href=x>` followed by `===` stays an HTML block. `<!-- c -->` followed by `===` gives the comment and then a `<p>===</p>`. `<b>x</b>` followed by `---` gives an `h2`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 129 s.
