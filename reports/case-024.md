# Report: case-024

Run: case-024-20261222183030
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
I fixed the bug in `src/rules.ts`. The repro now passes, as do the 2015 spec tests, 243 unit tests, ESLint on `src/rules.ts` and `tsc`.

**Cause:** the setext heading rules (`===` / `---` underlines) treated any line shaped like `<...>` as an HTML block. That had two effects:
- `<http://example.com>` and `<user@example.com>` could not be the first line of a heading, although they are autolinks.
- `<span>` on a second line broke the heading, although a standalone tag like this can't interrupt a paragraph in CommonMark.

**Fix:** the heading rules now follow CommonMark's HTML block start conditions:
- **First line:** it is rejected only if it really starts an HTML block, including a complete tag alone on its line.
- **Later lines:** only the block types that can interrupt a paragraph, such as `<div>`, comments and `<script>`, stop the heading. Tag names are still matched in either case.

To support this, I moved the tag and attribute patterns earlier in the file so both rule sets share them. In the pedantic paragraph rule, I also moved the `lheading` substitution to the end, so the later replacements don't alter the tag names inside it.

One other change in behaviour follows from this: a line such as `<div class="a">text` followed by `===` now starts an HTML block instead of becoming a heading, as CommonMark specifies.

I didn't add a spec test because you asked me not to change test files. I also didn't run the `recheck` backtracking scan or the benchmarks.

The whole chain (build, spec tests, unit tests, ESLint on `src/rules.ts` and `tsc`) ran on its own and exited 0, so my earlier answer stands.

## Fix
Branch crew/case-024-20261222183030, commit 232616b9fd02379e96a863409713f7442f43d24d.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..64c2428f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -129,7 +129,28 @@ const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
-const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
+const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|blockStart|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
+const _tag = 'address|article|aside|base|basefont|blockquote|body|caption'
+  + '|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption'
+  + '|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe'
+  + '|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option'
+  + '|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
+  + '|tr|track|ul';
+const _attribute = /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/;
+
+// the setext heading rules have no `i` flag, so spell out both cases of tag names
+const anyCase = (names: string) => names.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
+const _rawTag = anyCase('script|pre|style|textarea');
+// start conditions of html block types (1) to (6), which can interrupt a paragraph
+const _htmlInterrupt = ` {0,3}(?:</?(?:${anyCase(_tag)})(?:[ \\t]+|\\n|/?>)|<(?:(?:${_rawTag})(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`;
+// a type (7) block is a complete tag alone on its line: it can't be the first line
+// of a setext heading, but it can't interrupt one either
+const _htmlType7 = edit(' {0,3}<(?:(?!(?:rawTag)(?![a-zA-Z0-9-]))[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?[ \\t]*/?|/[a-zA-Z][a-zA-Z0-9-]*[ \\t]*)>[ \\t]*\\n')
+  .replace('rawTag', _rawTag)
+  .replace('attribute', _attribute)
+  .getRegex();
+const _htmlBlockStart = `${_htmlInterrupt}|${_htmlType7.source}`;
+
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
@@ -137,8 +158,10 @@ const lheading = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/\|table/g, '') // table not in commonmark
+  // html replacements go last: tag names would match the placeholders above
+  .replace(/html/g, _htmlInterrupt) // block html can interrupt
+  .replace('blockStart', _htmlBlockStart)
   .getRegex();
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
@@ -147,8 +170,9 @@ const lheadingGfm = edit(lheadingCore)
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
-  .replace(/html/g, / {0,3}<[^\n>]+>\n/) // block html can interrupt
   .replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/) // table can interrupt
+  .replace(/html/g, _htmlInterrupt) // block html can interrupt
+  .replace('blockStart', _htmlBlockStart)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
@@ -165,12 +189,6 @@ const list = edit(/^(bull)([ \t][^\n]*?)?(?:\n|$)/)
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
@@ -185,7 +203,7 @@ const html = edit(
 + ')', 'i')
   .replace('comment', _comment)
   .replace('tag', _tag)
-  .replace('attribute', /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/)
+  .replace('attribute', _attribute)
   .getRegex();
 
 const createParagraph = (listInterrupt: RegExp) => edit(_paragraph)
@@ -293,13 +311,13 @@ const blockPedantic: Record<BlockKeys, RegExp> = {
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
+    .replace('lheading', lheading) // last: its tag names would match the placeholders above
     .getRegex(),
 };
 

```

## Second opinion
Verdict: BROKEN

I broke the fix: the reported input's constructs are handled, but some inputs that used to convert correctly now don't. I compared against a build of `HEAD~1` and, for GFM and non-GFM mode, against the `commonmark` package.

**1. Pedantic mode no longer finds some setext headings** (`{pedantic: true}`)

| Input | Before | Now |
|---|---|---|
| `foo\n<div>x</div>\n===\n` | `<p>foo</p><h1><div>x</div></h1>` | `<p>foo\n<div>x</div>\n===</p>` |
| `foo\n<p>a</p>\n---\n` | `<p>foo</p><h2><p>a</p></h2>` | `<p>foo\n<p>a</p></p><hr>` |
| `foo\n<li>item\n---\n` | `<p>foo</p><h2><li>item</h2>` | `<p>foo\n<li>item</p><hr>` |
| `foo\n<table> x\n===\n` | `<p>foo</p><h1><table> x</h1>` | `<p>foo\n<table> x\n===</p>` |

The likely cause is that the pedantic paragraph rule (`src/rules.ts`, around line 320) reuses the CommonMark `lheading` pattern to decide where a paragraph stops. The fix made that pattern reject lines starting with these tags, but pedantic mode's own heading rule still accepts them.

**2. List items gain a wrong heading** (GFM and `gfm: false`)

| Input | Before (matches `commonmark`) | Now |
|---|---|---|
| `- x\n<!>\n===\n` | `<ul><li>x\n&lt;!&gt;\n===</li></ul>` | `<ul><li><h1>x\n&lt;!&gt;</h1></li></ul>` |
| `- x\n<1>\n===\n` | `<ul><li>x\n&lt;1&gt;\n===</li></ul>` | `<ul><li><h1>x\n&lt;1&gt;</h1></li></ul>` |

The same happens with `1. x`, and with the list inside a block quote. The underlying fault is older: `- x\n<b>bold</b>\n===` already produced this wrong heading before the fix. The old, broader HTML check happened to hide it for lines like `<!>`. These are contrived inputs, so this matters less than the pedantic break.

**Also seen, not counted against the fix:** `foo\n<div\n===\n` used to give `<h1>foo\n&lt;div</h1>` and now gives `<p>foo</p><p>&lt;div\n===</p>`. `commonmark` expects `<p>foo</p><div\n===`, so both are wrong. The new one is consistent with how `foo\n<div\nbar` already behaved.

A few long inputs aimed at slow regex matching showed no slo

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 167 s.
