# Report: case-024

Run: case-024-20261222215315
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
The setext-heading bug is fixed. The combined check still fails, but only at its last step, `npm run test:lint`, and the failure is not in code I changed.

- **Build, specs and unit tests:** `npm run build:esbuild`, `npm run test:specs` and `npm run test:unit` all exit 0. The repro passes.
- **Lint:** it reports one error, `@stylistic/space-before-function-paren` at `.crew/repro.mjs:27`. That file is the provided repro harness and has no changes in git. You said not to change test files, so I left it. Running `npx eslint src` on its own exits 0.
- **What I changed:** only `src/rules.ts`, as described in my earlier summary.

To get `npm run test:lint` to pass, someone needs to fix the spacing at `.crew/repro.mjs:27`, or exclude `.crew` from linting. I didn't do either.

The combined check still fails at `npm run test:lint`, and I haven't changed anything since the last run.

- **Passing:** `npm run build:esbuild`, `npm run test:specs` (2015 pass) and `npm run test:unit` (243 pass) all exit 0. The repro `node .crew/repro.mjs` exits 0.
- **Failing:** lint reports one error, `@stylistic/space-before-function-paren` at `.crew/repro.mjs:27`. `npx eslint src` exits 0, and my only change is in `src/rules.ts`.
- **Why I left it:** `.crew/repro.mjs` is the provided repro harness and has no changes in git. The task rules forbid changing test files, so I did not edit it.

To get the full chain green, someone needs to fix the spacing at `.crew/repro.mjs:27` or exclude `.crew` from ESLint. I'm not making either change.

**The fix:** setext heading rules in `src/rules.ts` now treat only real HTML block starts (types 1–6) as interrupting a heading. `<http://example.com>`, `<user@example.com>` and `<span>` followed by `===` or `---` now become headings, while `foo\n<div>\n===` stays a paragraph followed by an HTML block.

## Fix
Branch crew/case-024-20261222215315, commit 971f48f556fe4161da78fdbdb96b667b8083365b.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..64cf4c7d 100644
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
+const _htmlInterrupt = ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)';
 const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -137,7 +144,8 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
+  .replace(/html/g, _htmlInterrupt) // block html (types 1-6) can interrupt
+  .replace(/tag/g, _tag)
   .replace(/\|table/g, '') // table not in commonmark
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
@@ -147,8 +155,9 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, _htmlInterrupt) // block html (types 1-6) can interrupt
+  .replace(/tag/g, _tag)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +174,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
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
@@ -293,13 +296,13 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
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
+    .replace('lheading', lheading)
     .getRegex(),
 };
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output, and the other inputs I tried look right.

I built with `npm run build:esbuild`, which exited 0. The sandbox logged one refused Launch Services lookup, which had no effect on the build. I ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`, and changed no other files.

- **Reported input:** the output matches the expected HTML. The autolinks become `<h1>` and `<h2>` headings, `foo\n<span>\n===` becomes `<h1>`, and `foo\n<div>\n===` stays `<p>foo</p>` followed by the `<div>` block.
- **HTML blocks that must still interrupt a paragraph:** `foo` followed by `<div>`, `<p>`, `</div>`, `<pre>`, `<script>`, `<!-- -->`, `<?php`, `<![CDATA[` or `<!DOCTYPE>`, then `---` or `===`, still gives a paragraph plus an HTML block or `<hr>`. These are the cases that behaved correctly before the fix.
- **Inline-style tags:** `<span>`, `<a href=x>`, `<custom-el>` and `<span> x` after a text line become setext headings, including inside blockquotes and list items.
- **Tag at the start of a block:** `<span>\n===` and `<br>\n---` stay as HTML blocks. This is correct under CommonMark, where a lone complete tag starts a block.
- **Other options:** I ran the same cases with `pedantic: true` and `gfm: false`. The pedantic output differs, as expected, since pedantic mode doesn't follow CommonMark. I saw nothing that looked like a regression.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 133 s.
