# Report: case-029

Run: case-029-20261222231504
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
Fixed. `.crew/repro.mjs` now exits 0, and the existing spec tests (1995) and unit tests (243) pass. I didn't run lint or the type check.

**Cause:** the HTML block rules in `src/rules.ts` only accepted spaces between a tag name and its attributes. A tab was treated as plain text, so these tags were wrapped in `<p>` or didn't interrupt a paragraph.

**Fix:** I changed the space-only patterns to `[ \t]` in these places:
- the type-7 open-tag rule, in the separators before and between attributes, around `=`, and before `/>`
- `htmlBeginRegex`, which decides whether a line starts an HTML block
- the three `html` paragraph-interrupt patterns, which let a known tag like `<div\tclass>` interrupt a paragraph

The verification run passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 with no pipe, so the fix stands.

## Fix
Branch crew/case-029-20261222231504, commit f371af6bc92c2234e3552c21312dd0e252077a7e.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index f388280a..9ccdd31f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -109,7 +109,7 @@ export const other = {
   pedanticHeadingBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}#`)),
   // a list item ends where a paragraph would be interrupted, so this mirrors the
   // html start conditions in the paragraph rule below; type 7 is excluded there
-  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
+  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
   // list item and blockquote markers that open nested blocks at the start of a line, as in `- > # heading`
   nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,
@@ -179,12 +179,12 @@ const html = edit(
 + '|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)' // (4)
 + '|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)' // (5)
 + '|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (6)
-+ '|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) open tag
++ '|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) open tag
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 25 inputs with `.crew/probe/a.mjs`. I didn't change any other file.

- **Reported input:** it now gives the expected output. The `<z …>` lines come out as raw HTML blocks, `foo` is its own `<p>`, the `<div\tclass="a">` line follows it as raw HTML, and the `<div\tb>` line follows the `<ul>` as raw HTML instead of being absorbed into the `<li>`. The output has no blank lines between the tags, but the comparison ignores that whitespace.
- **Tab handling in other block types:** these all come out as raw HTML, or are parsed as expected:
  - `div`, `pre`, `script` and `style` with a tab before an attribute
  - an HTML comment containing a tab
  - `<?php\t…`
  - `details` with markdown inside
  - `table`
  - `</z\t>`, mixed-case `<Z\tA>` and `<z-a\tb>`
  - a single-quoted attribute value containing a tab
  - `<div\n\tclass>`
  - `<z\t\ta>` and `<z\t>`
- **Inline and nested cases:** inline `foo <span\tclass="a">` stays inline inside a `<p>`. A `<z\ta>` line directly after `foo` stays inside the paragraph, as CommonMark requires for a type-7 block. `> <div\tb>` inside a blockquote and `- <z\ta>` inside a list item both work.
- **Invalid tags:** these are still escaped as text, as expected:
  - `<z\ta="b"c>`, because there is no whitespace after the quoted value
  - `<z\t.>`
  - a tag broken by a blank line, `<z\ta\n\nb>`

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
