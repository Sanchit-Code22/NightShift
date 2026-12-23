# Report: case-024

Run: case-024-20261222230810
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
Fixed. The repro now exits 0, all 2015 spec tests and 243 unit tests pass, and eslint on `src/rules.ts` is clean.

**Cause:** The setext-heading regex (`lheading` in `src/rules.ts`) treated any `<...>` line as block HTML that blocks a heading. That covered autolinks (`<http://example.com>`) and inline tags like `<span>`. So `<http://example.com>\n===` was never parsed as a heading.

**Fix:**
- The `html` part of `lheadingCore` now matches only real CommonMark block-HTML starts (types 1–6: `div`, `script`, comments and so on). This is the same pattern the paragraph rule already uses. `foo\n<div>\n===` therefore still isn't a heading.
- I moved `_tag` above `lheadingCore` so the rule can use it.
- The `html` placeholder is now replaced last in both `lheading` variants, and `lheading` is substituted last in the pedantic paragraph rule. The tag list contains words like `table` and `blockquote`, which later `replace` calls would otherwise corrupt. That caused a spec failure along the way, now fixed.

I didn't run `npm run test:types` or the umd/cjs checks. The earlier `test:lint` failure was a different error from a prior run. I only re-ran eslint on `src/rules.ts` afterwards.

The setext-heading bug is fixed. The repro `.crew/repro.mjs` now exits 0.

The chained check `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src/rules.ts` exited 0 on its own, with no pipe. I did not run `npm run test:types` or the umd/cjs test scripts.

The earlier failing chains all ran before the last two ordering fixes in `src/rules.ts`, which clear the spec failure and the lint error seen in those runs. The last full run covers the spec and unit tests.

The `lheading` regex treated any `<...>` line as block HTML, so `<http://example.com>` or `<span>` followed by `===` never became a heading. It now blocks a heading only for real block-HTML starts such as `<div>`. The change is in `src/rules.ts`.

## Fix
Branch crew/case-024-20261222230810, commit 849bb3e8e72558aede4f171943409eb3cc56105a.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..8341a6f1 100644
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
+// html blocks of types (1) to (6) can interrupt a paragraph; other tags (e.g. `<span>`, autolinks) cannot
+const lheadingHtml = ' {0,3}(?:</?(?:' + _tag + ')(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)';
 const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -137,8 +145,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, lheadingHtml) // block html can interrupt; replaced last since the tag list contains rule names
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +155,8 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, lheadingHtml) // block html can interrupt; replaced last since the tag list contains rule names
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
+    .replace('lheading', lheading) // last: its html tag list contains other rule names
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 40 new inputs, each with `{silent:true}`. Some also ran with `gfm:false`, and the results matched. Every output I checked matches CommonMark. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I didn't change any other file.

- **Reported input:** it now gives the expected output exactly, with `gfm:true` and `gfm:false`.
- **Autolinks:**
  - `<http://a.b>\nbar\n===` gives an h1.
  - `foo\n<http://a.b>\n---` gives an h2.
- **Type-7 HTML blocks:** these are a complete open tag alone on a line.
  - At the start of a block, `<span>\n===`, `<a href=x>\n===` and `<b>\n---` stay HTML blocks with the underline kept as text.
  - After a paragraph line, `foo\n<custom-el>\n===`, `foo\n<a>\n===` and `foo\n<a href="x">\n---` become headings.
  - Inside a blockquote or list, `foo\n<span>\n===` still becomes a heading.
- **Type-6 blocks:** `foo\n<div>\n---`, `foo\n<table>\n===`, `foo\n<pre>\n---` and `foo\n</div>\n===` still interrupt the paragraph. The underline stays literal.
- **Other block types:**
  - A comment followed by `===` gives the comment, then `<p>===</p>`.
  - `<?php ?>\n---` gives the processing instruction, then an `<hr>`.
  - `foo\n<![CDATA[\n===` stays an HTML block.
- **Inline HTML:** `foo <b>\n===`, `<b>x</b> y\n===`, `<b>x</b>\n===`, `foo\n<a\nhref=x>\n===` and `foo\n<b\n===` give headings with the inline HTML intact or escaped as expected.
- **Blank line before the underline:** `foo\n<span>\n\n===` gives a paragraph, then `<p>===</p>`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 133 s.
