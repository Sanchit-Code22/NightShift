# Report: case-029

Run: case-029-20261223070531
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
Repro passes and all spec and unit tests pass (1995 tests, 0 failures). I did not run lint, the type check or `test:recheck`.

**Cause:** the HTML block regexes in `src/rules.ts` only accepted spaces, not tabs, after a tag name and around attributes.
- Type‑7 open tags (`<z\ta>`) never matched as HTML blocks, so they became paragraphs.
- Tab‑separated `<div\tclass="a">` could not interrupt a paragraph or a list item.

**Fix:** in `src/rules.ts` I replaced the space‑only patterns with `[ \t]` equivalents in these places:
- the attribute pattern, including the whitespace around `=`
- the whitespace before `/?>` in the type‑7 rule
- the paragraph and table HTML interrupt lookaheads
- `htmlBeginRegex`

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0.

I didn't run lint, the type check or `test:recheck`.

## Fix
Branch crew/case-029-20261223070531, commit fc31ebf0248e869fa4eee423dbb8ac549eb66192.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 23 inputs through `new Marked({silent:true}).parse`, including the reported one.

- **Reported input:** it now matches the expected output. Each tab-separated `<z …>` is a raw HTML block. `foo` is a paragraph followed by the `<div\tclass="a">` block. The `<ul>` has `<li>a</li>`, and `<div\tb>` comes after the list.
- **Tab variants that behave correctly:**
  - Block tags (`div`, `pre`, `script`, `style`, `details`, `table`) with a tab after the tag name.
  - A closing tag with a tab (`</div\t>`).
  - Double tabs (`<z\t\ta>`), a lone tab (`<z\t>`), and single-quoted attribute values.
  - A tag split across lines with a tab (`<div\n\tclass=a>`).
- **Cases that still give a paragraph, as CommonMark requires:**
  - A tab-separated `<z>` tag right after `foo` (`foo\n<z\ta>`).
  - Text after the tag on the same line (`<z\ta=b c>x`).
  - Inline use (`a <z\tb> c`).
  - A tag with a newline before its attribute (`<z\n a>`).
- **Invalid tags that are escaped as text:** `<z\tfoo="b"bar>`, `<z\t'a>` and `<z\ta=>` all come out as escaped text.
- **Containers:** the tag inside a blockquote and inside a list item renders as raw HTML.

Probe script: `.crew/probe/a.mjs`.

The build rewrote the git-ignored files in `lib/`. I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
