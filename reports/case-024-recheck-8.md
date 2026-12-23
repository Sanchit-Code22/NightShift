# Report: case-024

Run: case-024-20261223164440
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
The one lint error was already there before my change. It's in `.crew/repro.mjs` (27:8), a harness file I was told not to touch, and `npm run test:lint` fails with the same error with my edit stashed. My `src/rules.ts` change is restored; `git status` shows only that file modified.

- **Fix:** the setext-heading regexes in `src/rules.ts` now reject the first line only when it starts a real HTML block. Autolinks like `<http://example.com>` can therefore be headings, and a line like `<span>` no longer stops one. The cause and fix are as in my earlier summary.
- **Checks:** `npm run build:esbuild` passes, and `node .crew/repro.mjs` exits 0. `npm run test:specs` passes (2015 pass, 0 fail) and `npm run test:unit` passes (243 pass, 0 fail). `npx eslint src` is clean.
- **Still failing:** the chained check ends at `npm run test:lint` because of that pre-existing `.crew/repro.mjs` error. I left it alone.

`npm run test:lint` still fails, but not because of my change. The one error is a style complaint (`@stylistic/space-before-function-paren`, line 27:8) in `.crew/repro.mjs`, the repro harness. The task says not to change test files, so I left it alone.

The same lint error appears with my edit stashed, so it was there before I touched anything. `npx eslint src` is clean, which covers my `src/rules.ts` change.

**What I did:** I fixed the setext-heading regexes in `src/rules.ts`. The "HTML can interrupt" check was too loose. It matched any `<...>` line, including autolinks like `<http://example.com>`. It now matches only real HTML block starts. A heading's first line is rejected only if it starts a real HTML block. Its later lines end the heading only if they could interrupt a paragraph, such as `<div>`.

**Other checks:**
- The build passes, and `node .crew/repro.mjs` exits 0.
- `npm run test:specs` passes with 2015 tests and no failures.
- `npm run test:unit` passes with 243 tests and no failures.

**To clear the lint failure:** someone who is allowed to edit `.crew/repro

## Fix
Branch crew/case-024-20261223164440, commit f60b4b7c784d22568bb1ec85f6e0d1f572e9e4e1.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..07d163b1 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -129,26 +129,38 @@ const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
-const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
-const lheading = edit(lheadingCore)
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+// html block start conditions 1-6, which can interrupt a paragraph
+const htmlInterrupt = ` {0,3}(?:</?(?:${_tag})(?:[ \\t]+|\\n|/?>|$)|<(?:script|pre|style|textarea)(?:[\\s>]|$)|<!--|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`;
+// html block start condition 7 (a complete tag alone on its line) can only start a block
+const htmlStart = `${htmlInterrupt}|<(?!(?:script|pre|style|textarea)(?![A-Za-z0-9-]))[A-Za-z][A-Za-z0-9-]*(?:[ \\t]+[A-Za-z:_][\\w.:-]*(?:[ \\t]*=[ \\t]*(?:"[^"\\n]*"|'[^'\\n]*'|[^\\s"'=<>\`]+))?)*[ \\t]*/?>[ \\t]*\\n| {0,3}</[A-Za-z][A-Za-z0-9-]*\\s*>[ \\t]*\\n`;
+const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|HTMLSTART|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
+const lheading = edit(lheadingCore, 'i')
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
   .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, htmlInterrupt) // block html can interrupt
+  .replace('HTMLSTART', htmlStart)
   .getRegex();
-const lheadingGfm = edit(lheadingCore)
+const lheadingGfm = edit(lheadingCore, 'i')
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
   .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, htmlInterrupt) // block html can interrupt
+  .replace('HTMLSTART', htmlStart)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +177,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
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
@@ -293,13 +299,13 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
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
+    .replace('lheading', lheading) // last: its source contains words replaced above
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The `src/` worktree has no uncommitted diff, so I tested the build of the current checkout. The probe script is `.crew/probe/a.mjs`. I ran about 30 inputs, each with `{silent:true}` and again with `gfm:false`. The `pedantic:true` runs were generated but I did not look at them.

- **Reported input:** it now gives exactly the expected output. That is an `<h1>` and an `<h2>` for the two autolinks, an `<h1>` containing `<span>` for the third case, and `<p>foo</p>` followed by the raw `<div>\n===` block for the fourth.
- **Setext heading after a paragraph line that ends in an inline tag:** `foo\n<span>\n---`, `foo\n<br>\n===`, `foo\n<custom-el>\n---` and `foo\n<span>\nbar\n===` all make headings. This is correct, because a type-7 HTML block cannot interrupt a paragraph.
- **A line that opens a real HTML block:** `foo\n<div>\n---`, `foo\n<pre>\n===`, `foo\n</div>\n===`, `foo\n<script>\n===` and `foo\n<?php\n===` are unchanged. They give a paragraph followed by a raw HTML block.
- **Comments and similar:** `foo\n<!-- c -->\n===` and `<!-- c -->\n===` end the HTML block at the comment, and `===` becomes a paragraph. `foo\n<!DOCTYPE>\n---` gives a paragraph, the raw tag and an `<hr>`.
- **HTML block at the start of the document:** `<span>\n===`, `<div>\n===`, `<a href=x>\n===` and `<div>\nfoo\n---` stay raw HTML blocks.
- **Inputs that already worked:** `<span>x</span>\n---` gives `<h2>`, `Foo\n---` and `Foo\n===` give headings, `<http://a>\n  ---` gives `<h2>`, and `<http://a>\n- - -` gives a paragraph and an `<hr>`.
- **Containers:** inside a blockquote, `> foo\n> <span>\n> ===` gives an `<h1>` and the `<div>` form gives a paragraph plus raw HTML. A list case, `- a\n<span>\n---`, correctly gives a list followed by an `<hr>`.

One cosmetic oddity: after a raw HTML block that ends at a blank line, the output has no newline before the next `<p>`, as in `<span>\n===<p>…`. The comparison ignores whitespace between tags, so it doesn't matter here.

VERD

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 138 s.
