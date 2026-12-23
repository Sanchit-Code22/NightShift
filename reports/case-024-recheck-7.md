# Report: case-024

Run: case-024-20261223151255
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
The one remaining lint error is in `.crew/repro.mjs`. That is the provided repro script, not code I changed, so I'm leaving it alone.

- **Fix:** I fixed `src/rules.ts` so setext headings can contain autolinks and inline tags like `<span>`. The cause was a loose "HTML can interrupt" check in the setext-heading rules.
- **Repro:** `node .crew/repro.mjs` exits 0.
- **Build:** `npm run build:esbuild` succeeds.
- **Specs:** `npm run test:specs` passes, 2015 of 2015.
- **Unit tests:** `npm run test:unit` passes, 243 of 243.
- **Lint:** `npm run test:lint` fails on one error, `@stylistic/space-before-function-paren` at `.crew/repro.mjs` line 27. I did not run `eslint --fix` on that file, since it is outside the task. `src/rules.ts` has no lint errors.

I made no further changes this turn. The only failing check is lint, and the one error is outside the task.

- **Fix:** `src/rules.ts` now lets setext headings contain autolinks and inline tags like `<span>`. The setext-heading rules had a loose "HTML can interrupt" check, and I replaced it with the real CommonMark HTML-block start conditions. So `<div>` still blocks a heading, but `<http://example.com>` and `<span>` no longer do.
- **Repro:** `node .crew/repro.mjs` exits 0.
- **Build, specs, unit tests:** `npm run build:esbuild` succeeds. `npm run test:specs` passes 2015 of 2015, and `npm run test:unit` passes 243 of 243.
- **Lint:** `npm run test:lint` fails on one error, `@stylistic/space-before-function-paren` at `.crew/repro.mjs` line 27. That file is the provided repro script and I didn't touch it. I haven't checked whether the error predates my changes, but the lint output names no other file. Fixing it would mean editing a file outside `src/` for a style rule. If you want the full chain to go green, run `npx eslint --fix .crew/repro.mjs`.

## Fix
Branch crew/case-024-20261223151255, commit 3b6cfa047c60aeeea3b4d57b2841b999b986502c.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..c74f54a1 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -126,6 +126,14 @@ const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+// html block start conditions 1-6 (type 7 cannot interrupt a paragraph)
+const lheadingHtml = new RegExp(` {0,3}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i');
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
@@ -137,8 +145,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  .replace(/html/g, lheadingHtml) // block html can interrupt (last: its source contains words replaced above)
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +155,8 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, lheadingHtml) // block html can interrupt (last: its source contains words replaced above)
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
+    .replace('lheading', lheading) // last: its source contains words replaced above
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now renders exactly as expected after `npm run build:esbuild`.

I tried 34 other inputs with `{silent:true}`, using the scripts `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I judged each output against CommonMark's rules from memory and didn't run a reference parser.

- **Autolink headings:** `<http://a.b>` followed by `===` or `---` becomes a heading, including when text comes before or after it. Nothing breaks when the heading is followed by `bar`.
- **Inline tag inside a paragraph:** `foo\n<span>\n===` and `foo\n<span>\n---` give a heading. `foo\n<span>\n- - -` correctly gives a paragraph plus `<hr>`.
- **Four-space indent:** `foo\n<span>\n    ===` stays a paragraph.
- **Block-level and special tags:** `<div>`, `<pre>`, `<script>`, `<?php`, `<!-- -->` and a lone `<span>` at the start of a document still start an HTML block. The `===` or `---` stays inside the block, or becomes a paragraph after a comment. This is consistent with CommonMark.
- **Tags with text after them:** `<span>foo\n---` gives an `h2`, because the tag isn't alone on its line.
- **Containers and line endings:** the `<span>` case behaves the same inside lists and blockquotes. CRLF line endings also work.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 131 s.
