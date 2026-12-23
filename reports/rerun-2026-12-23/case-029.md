# Report: case-029

Run: case-029-20261222220029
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
expected: "<z\ta>\n<z\ta=\"b\">\n<z a=\"b\"\tc>\n<z\ta\t=\t\"b\">\n<z\t/>\n<p>foo</p>\n<div\tclass=\"a\">\n<ul>\n<li>a</li>\n</ul>\n<div\tb>\n"
actual:   "<p><z\ta></p>\n<p><z\ta=\"b\"></p>\n<p><z a=\"b\"\tc></p>\n<p><z\ta\t=\t\"b\"></p>\n<p><z\t/></p>\n<p>foo\n<div\tclass=\"a\"></p>\n<ul>\n<li>a<div\tb></li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 220b32b56f; older ones cannot be built).

## Cause
The bug is fixed. `node .crew/repro.mjs` now prints "PASS: output is as expected" and exits 0. All 1995 spec tests and 243 unit tests also pass. I did not run lint, the type check or `test:recheck`.

**Cause:** The block-level HTML rules in `src/rules.ts` only treated a literal space as whitespace inside tags. A tab between the tag name and its attributes, or around `=`, therefore stopped `<z\ta>` from matching as an HTML block. The tab also stopped `<div\tclass="a">` from interrupting a paragraph or list item.

**Fix:** In `src/rules.ts`, I changed the space-only patterns to `[ \t]`:
- the type-7 open-tag rule and its attribute pattern (spacing before attributes, around `=`, and before `/>`);
- the paragraph and GFM table "html interrupt" patterns;
- `htmlBeginRegex`, which decides whether an HTML block can start inside a list item.

I left `lib/` alone, since it's generated build output.

## Fix
Branch crew/case-029-20261222220029, commit 9c4b09dffb15fab69c879b2e30cf700f5f82b5bc.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index f388280a..984db376 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -109,7 +109,7 @@ export const other = {
   pedanticHeadingBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}#`)),
   // a list item ends where a paragraph would be interrupted, so this mirrors the
   // html start conditions in the paragraph rule below; type 7 is excluded there
-  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
+  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
   nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
@@ -179,12 +179,12 @@ const html = edit(
 + '|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)' // (4)
 + '|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)' // (5)
 + '|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (6)
-+ '|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) open tag
++ '|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) open tag
 + '|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) closing tag
 + ')', 'i')
   .replace('comment', _comment)
   .replace('tag', _tag)
-  .replace('attribute', / +[a-zA-Z:_][\w.:-]*(?: *= *"[^"\n]*"| *= *'[^'\n]*'| *= *[^\s"'=<>`]+)?/)
+  .replace('attribute', /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/)
   .getRegex();
 
 const createParagraph = (listInterrupt: RegExp) => edit(_paragraph)
@@ -195,7 +195,7 @@ const createParagraph = (listInterrupt: RegExp) => edit(_paragraph)
   .replace('blockquote', ' {0,3}>')
   .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
   .replace('list', listInterrupt)
-  .replace('html', ' {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
+  .replace('html', ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
   .replace('tag', _tag) // pars can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
@@ -248,7 +248,7 @@ const gfmTable = edit(
   .replace('code', '(?: {4}| {0,3}\t)[^\\n]')
   .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
   .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]') // any bullet ends the table rows
-  .replace('html', ' {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
+  .replace('html', ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
   .replace('tag', _tag) // tables can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
@@ -264,7 +264,7 @@ const blockGfm: Record<BlockKeys, RegExp> = {
     .replace('blockquote', ' {0,3}>')
     .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
     .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]') // only non-empty lists starting from 1 can interrupt
-    .replace('html', ' {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
+    .replace('html', ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
     .replace('tag', _tag) // pars can be interrupted by html blocks of types (1) to (6)
     .getRegex(),
 };

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The tab-separated tag cases behave the same as their space-separated versions.

I rebuilt with `npm run build:esbuild` and ran about 25 new inputs through `new Marked({silent:true}).parse`.

- **Reported input:** the output now matches the expected HTML. The five `<z …>` lines are raw HTML blocks. `foo` is a paragraph. `<div\tclass="a">` and `<div\tb>` stay raw, and the list is intact.
- **Tab after known block tags** (`div`, `pre`, `script`, `style`, `details`, `table`): all render as raw HTML blocks.
- **Other tab cases:** an uppercase `<Z\ta>`, `<z\t>` and `<z\ta>text` (a paragraph, as expected for inline text after a tag) all behave sensibly. So do `<a\thref=x>` inline and a `<div\tb>` inside a blockquote.
- **Previously working inputs:** `<z a>\nfoo` and `<z\ta>\nfoo` give identical output.
- **Odd cases:** `<z\ta='b\n'>` becomes a paragraph. A tag split across lines, such as `<z\ta\n>` or `<z class="a"\n>`, comes out the same way with spaces and with tabs, so the tab fix didn't cause it. That behaviour already existed.

My probe scripts are `.crew/probe/p.mjs` and `.crew/probe/q.mjs`. I changed no other files, apart from the rebuilt, git-ignored `lib/` bundles from the build.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
