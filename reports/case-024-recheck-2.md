# Report: case-024

Run: case-024-20261223065757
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
expected: "<h1><a href=\"http://example.com\">http://example.com</a></h1>\n<h2><a href=\"mailto:user@example.com\">user@example.com</a></h2>\n<h1>foo\n<span></h1>\n<p>foo</p>\n<div>\n===\n"
actual:   "<p><a href=\"http://example.com\">http://example.com</a>\n===</p>\n<p><a href=\"mailto:user@example.com\">user@example.com</a></p>\n<hr>\n<p>foo\n<span>\n===</p>\n<p>foo</p>\n<div>\n===\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 6b585065fc; older ones cannot be built).

## Cause
The bug is fixed. `node .crew/repro.mjs` now prints PASS. The spec tests (2015) and unit tests (243) all pass, and `eslint src` reports nothing.

**Cause:** In `src/rules.ts`, the setext-heading rule (`lheading`) used `<[^\n>]+>\n` as its "block HTML" check. Any line that was just `<...>`, like an autolink or `<span>`, was treated as an HTML block start. That stopped the heading from matching as the first line, or as a continuation line. It also never recognised a real block tag like `<div>` as an interrupter, because that check only fired for tags written on a line by themselves.

**Fix:**
- **HTML check:** The check now uses the same CommonMark HTML-block start conditions the paragraph rule uses. That means the block-tag list plus script/pre/style, comments and the like.
- **Ordering:** To share the tag list, I moved `_tag` above the `lheading` definitions. The `html` replacement now runs last in both `lheading` and `lheadingGfm`, because the tag list contains words like `table` that earlier replacements would otherwise rewrite.
- **Pedantic paragraph:** In the pedantic `paragraph` rule, the `lheading` substitution now runs last for the same reason. Otherwise the tag names inside it get rewritten, which broke the `markdown_documentation_syntax` spec.

`npm run test:lint` still reports one error, in `.crew/repro.mjs` (a space before function parentheses). I didn't touch that file.

The bug is fixed. This run passed: `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src` exited 0 with no pipe after it. `node .crew/repro.mjs` also prints PASS.

I didn't re-run `npm run test:lint`. It reported one error earlier, in `.crew/repro.mjs` (a space before function parentheses), which I didn't touch. `eslint src` is clean.

The cause and fix are as in my earlier message. The setext-heading rule in `src/rules.ts` treated any line that was just `<...>` as an HTML block start, so `<http://example.com>` and `<span>` blocked the heading. It now uses t

## Fix
Branch crew/case-024-20261223065757, commit 832092c1311dd5361e0ff7ad21edd86fd4aa5b46.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..9e0c15fc 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -129,6 +129,13 @@ const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+const lheadingHtml = ` {0,3}(?:</?(?:${_tag})(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`;
 const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -137,8 +144,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, lheadingHtml) // block html can interrupt
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +154,8 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, lheadingHtml) // block html can interrupt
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
+    .replace('lheading', lheading) // last: lheading contains tag names
     .getRegex(),
 };
 

```

## Second opinion
Verdict: BROKEN

I couldn't break the fix on the reported input, but I found one case it gets wrong: block-HTML tag names written in uppercase or mixed case. I changed no files apart from the probe scripts `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

**What passed.** The full reported input now produces the expected output. I also tried these cases, with gfm on and off, plus pedantic mode:
- Lowercase block tags (`div`, `pre`, `table`, `p`, `script`) followed by `===` or `---` give a paragraph, then the HTML block, as expected.
- `<!-- -->`, `<?php`, `<!DOCTYPE>` and `<![CDATA[` also give a paragraph followed by an HTML block.
- Inline tags (`<span>`, `<a>`, `<b>`) still make a setext heading.
- A four-space-indented `<div>` still continues the paragraph and becomes a heading.
- Plain setext headings (`Foo\n---`) and multi-line setext headings are unchanged.

**What fails.** The new `lheadingHtml` pattern in `src/rules.ts` has no case-insensitive flag. A tag name such as `<DIV>` therefore isn't recognised as block HTML that interrupts a setext heading. The normal paragraph and HTML rules do treat these as block HTML (`foo\n<DIV>\nbar` stays a paragraph), and CommonMark says tag names are matched case-insensitively. Each of these wrongly becomes a heading:

| Input | Actual output | Expected |
|---|---|---|
| `foo\n<DIV>\n===\n` | `<h1>foo\n<DIV></h1>` | `<p>foo</p>\n<DIV>\n===` |
| `foo\n<Div>\n---\n` | `<h2>foo\n<Div></h2>` | `<p>foo</p>\n<Div>\n---` |
| `foo\n<SCRIPT>\n===\n` | `<h1>foo\n<SCRIPT></h1>` | `<p>foo</p>\n<SCRIPT>\n===` |

These outputs are the same with gfm on and off.

Also, the pedantic-mode output for the reported input differs from the expected output. I didn't check whether that was already the case before the fix.

VERDICT: BROKEN — `foo\n<DIV>\n===\n`, `foo\n<Div>\n---\n`, `foo\n<SCRIPT>\n===\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 133 s.
