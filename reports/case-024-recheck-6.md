# Report: case-024

Run: case-024-20261223133807
Outcome: **solved** (fixed on attempt 2)
Confidence: **73 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 8 | 15 |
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
The repro now exits 0, and the full spec suite (2015) and unit tests (243) pass. `eslint` on `src/rules.ts` printed no errors.

**Cause:** Setext headings (`===` or `---` under a line) were never recognised when the heading text started with an autolink such as `<http://example.com>`. The old `lheading` rule treated any `<...>` line as a block-HTML start, so it refused to match. It also wrongly let `<span>` or `<div>` text interrupt a heading.

**Fix:** In `src/rules.ts`, `lheading` and `lheadingGfm` now use a proper block-HTML start pattern, built from the CommonMark type 1–6 conditions. Inline tags and autolinks no longer count as block HTML.

The earlier attempt broke `markdown_documentation_syntax` because pedantic mode embeds `lheading` into its paragraph regex. That paragraph regex then runs `.replace('blockquote', …)`, `.replace('|table', '')` and `.replace('|html', '')`, which rewrote tag names inside the embedded pattern. I moved the `lheading` substitution to the end of that chain so the embedded pattern stays intact.

The fix is in and passes. The chained command (build, spec tests, unit tests, then `eslint src/rules.ts`) exited 0 as a single run.

The one earlier failure, `markdown_documentation_syntax`, came from my first attempt. It no longer fails. The repro, run before the final check, printed `PASS: output is as expected`.

The change is in `src/rules.ts`. The `lheading` rule now uses a proper block-HTML start pattern, so an autolink like `<http://example.com>` can be a setext heading. In pedantic mode, the paragraph rule now substitutes `lheading` last, so its tag names aren't rewritten by the earlier replacements.

## Fix
Branch crew/case-024-20261223133807, commit 2ccea43cbbd39ef7d2709157414929e2f340f07a.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..1c71cccc 100644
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
+// html blocks of types (1) to (6) can interrupt a paragraph; inline tags and autolinks cannot
+const lheadingHtml = new RegExp(` {0,3}(?:</?(?:${_tag})(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`);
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
@@ -293,13 +295,14 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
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
+    // last: the lheading source contains tag names that the replacements above would alter
+    .replace('lheading', lheading)
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

The fix held. I ran 26 inputs against the fresh build, including the reported one, and every output matched what CommonMark specifies. The build was `npm run build:esbuild`. The probe is `.crew/probe/a.mjs`.

The reported input now gives exactly the expected HTML.

- **Autolinks:** `<http://example.com>` and `<user@example.com>` followed by `===` or `---` become `<h1>` and `<h2>`.
- **Paragraph continuation:** `foo\n<span>\n===` and `a\n<span>\nb\n===` become an `<h1>` that keeps the `<span>` line. `foo\n<br>\n===` and `foo\n<span>\n---` behave the same way.
- **Real HTML blocks:** `foo\n<div>`, `<pre>`, `<script>` or `<p>`, followed by `===` or `---`, still give `<p>foo</p>` plus a raw HTML block. A `<div>`, `<span>`, `<a href=x>`, `<table>` or custom element at the start of the document, followed by `===`, `---` or indented `===`, stays a raw HTML block. `<hr>\n---` is also unchanged.
- **Comments and processing instructions:** `<!-- c -->\n===` gives the comment followed by `<p>===</p>`.
- **Inline HTML:** `<span>foo</span>\n===` and `<b>bold</b>\n---` become headings.
- **Containers:** `> <span>\n> ===` and `- <span>\n  ===` give the same raw-HTML result inside a blockquote or list item. Marked does not turn them into headings there.
- **Blank line:** `<span>\n\n===` gives the span followed by `<p>===</p>`.

VERDICT: HOLDS

## Tirion permissions
- treat (run 1): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 3. Active time: 192 s.
