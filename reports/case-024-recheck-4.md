# Report: case-024

Run: case-024-20261223092604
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
The bug is fixed, but `npm run test:lint` still fails. The one error is in `.crew/repro.mjs` (line 27, `@stylistic/space-before-function-paren`). That file is a provided repro that I didn't change, and the same error appears with my change stashed. I left it alone because it's outside this task and the rules say not to change test files.

**What I changed:** In `src/rules.ts`, the commonmark and GFM setext-heading regexes now treat only real CommonMark block-HTML starts (types 1–6) as interrupting a heading. Before, any `<…>` line counted. That is why `<http://example.com>`, `<user@example.com>` and `<span>` stopped headings from forming. `<div>` still ends the paragraph, as expected. Pedantic mode keeps the old pattern through its own `lheadingPedantic`.

**What the checks show:**
- **Repro:** `node .crew/repro.mjs` prints PASS and exits 0.
- **Spec tests:** `npm run test:specs` passes 2015 and fails none.
- **Unit tests:** `npm run test:unit` passes 243 and fails none.
- **Lint:** `npx eslint src` passes, so the only lint failure is the one in `.crew/repro.mjs`.

The combined check still fails only at its last step, `test:lint`. That failure isn't caused by my change.

- **Fix:** In `src/rules.ts`, the commonmark and GFM setext-heading regexes now treat only real block-HTML starts (types 1–6) as interrupting a heading. Pedantic mode keeps the old pattern.
- **`build:esbuild`:** passes.
- **`test:specs`:** passes 2015 and fails none.
- **`test:unit`:** passes 243 and fails none.
- **Repro:** `node .crew/repro.mjs` prints PASS.
- **`test:lint`:** fails with one error, in `.crew/repro.mjs` line 27 (`@stylistic/space-before-function-paren`). That is the provided repro file, and the same error shows up with my change stashed. `npx eslint src` is clean.

I left `.crew/repro.mjs` alone because it's a test file and the rules say not to change those. Fixing the error would mean someone with permission to edit it removes the space before the function parentheses on that lin

## Fix
Branch crew/case-024-20261223092604, commit 180972562616ddc6859fe419c46e14b8689e4ed2.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..c651a2df 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -126,11 +126,28 @@ const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
 const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
+  .replace(/bull/g, bullet) // lists can interrupt
+  .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
+  .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
+  .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
+  .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
+  .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
+  .replace(/html/g, / {0,3}(?:<\/?(?:tag)(?:[ \t]+|\n|\/?>)|<(?:(?:script|pre|style|textarea)(?:[\s>]|$)|!--)|<\?|<![A-Za-z]|<!\[CDATA\[)/) // block html (types 1-6) can interrupt
+  .replace(/\|table/g, '') // table not in commonmark
+  .replace(/tag/g, _tag)
+  .getRegex();
+const lheadingPedantic = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
   .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
@@ -147,8 +164,9 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
+  .replace(/html/g, / {0,3}(?:<\/?(?:tag)(?:[ \t]+|\n|\/?>)|<(?:(?:script|pre|style|textarea)(?:[\s>]|$)|!--)|<\?|<![A-Za-z]|<!\[CDATA\[)/) // block html (types 1-6) can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/tag/g, _tag)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +183,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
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
@@ -293,7 +305,7 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
   paragraph: edit(_paragraph)
     .replace('hr', hr)
     .replace('heading', ' *#{1,6} *[^\n]')
-    .replace('lheading', lheading)
+    .replace('lheading', lheadingPedantic)
     .replace('|table', '')
     .replace('blockquote', ' {0,3}>')
     .replace('|fences', '')

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 45 new inputs in default, `gfm:false` and `pedantic:true` modes, using `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The reported input now gives the expected output in default and `gfm:false` modes.

- **Paragraph followed by a setext underline:** `foo` followed by an inline tag such as `<span>`, `<a>` or `</span>` and then `===` or `---` becomes a heading. This also works inside blockquotes and list items, with leading spaces, and when text follows the tag.
- **Block-level tags that interrupt a paragraph:** `<div>`, `<p>`, `<pre>`, `<script>` and `<!-- -->` after `foo` still start an HTML block, so the paragraph stays separate and the underline is not a heading. This matches CommonMark.
- **Autolinks:** `<http://a.b> x` and `<user@example.com>` followed by `===` become headings. A blank line before the underline correctly gives a paragraph instead.
- **Tag alone at the start of a block:** `<span>\n===`, `<?php\n===` and `<![CDATA[\n===` stay HTML blocks. That is correct, because a complete tag alone on a line starts one.
- **Pedantic mode:** `pedantic:true` gives different output (for example `<h1><span></h1>`). I didn't compare it against the original code, since the working tree has no `src` changes against HEAD.

One cosmetic oddity: `foo\n<div>\n===\n\nbar` renders as `===<p>bar</p>`, with no newline between the HTML block and the next paragraph. The comparison rule ignores whitespace between tags, so it doesn't matter.

I rebuilt `lib/` with `npm run build:esbuild`, which rewrote the git-ignored `lib/marked.*` files. I changed nothing else except the probe scripts.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 142 s.
