# Report: case-047

Run: case-047-20261223141514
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
expected: "<div\tclass=\"x\">\n*stays raw*\n</div>\n<TABLE\tclass=\"x\"><tr><td>\n*stays raw*\n</td></tr></TABLE>\n<div\t\nclass=\"x\">\n*stays raw*\n</div>\n<blockquote>\n<div\tclass=\"x\">\n*stays raw*\n</div>\n</blockquote>\n"
actual:   "<p><div\tclass=\"x\">\n<em>stays raw</em></p>\n</div><p><TABLE\tclass=\"x\"><tr><td>\n<em>stays raw</em></p>\n</td></tr></TABLE><p><div\t\nclass=\"x\">\n<em>stays raw</em></p>\n</div><blockquote>\n<p><div\tclass=\"x\">\n<em>stays raw</em></p>\n</div></blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 28528ff259; older ones cannot be built).

## Cause
**Cause:** the HTML block start rules only accepted spaces after a block tag name (`(?: +|…)`). A tab, as in `<div<TAB>class="x">`, meant the tag wasn't recognised as an HTML block. The text was then parsed as a paragraph, so `*stays raw*` became `<em>`.

**Fix:** in `src/rules.ts` I changed the whitespace after the tag name from ` +` to `[ \t]+`. This covers the type-6 `html` rule, the `paragraph`, `blockquote` and GFM-table interrupt patterns, and `htmlBeginRegex`.

After `npm run build:esbuild`, `node .crew/repro.mjs` prints "PASS" and exits 0. `npm run test:specs` passes all 1939 tests. I did not run the unit tests, lint or the type check.

## Fix
Branch crew/case-047-20261223141514, commit ee15df7c2ccf4507da068f87ef89f637006166c0.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..e38426e4 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -104,7 +104,7 @@ export const other = {
   pedanticHeadingBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}#`)),
   // a list item ends where a paragraph would be interrupted, so this mirrors the
   // html start conditions in the paragraph rule below; type 7 is excluded there
-  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
+  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
   blockquoteBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}>`)),
 };
 
@@ -165,7 +165,7 @@ const html = edit(
 + '|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)' // (3)
 + '|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)' // (4)
 + '|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)' // (5)
-+ '|</?(tag)(?: +|\\n|/?>)[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (6)
++ '|</?(tag)(?:[ \\t]+|\\n|/?>)[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (6)
 + '|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) open tag
 + '|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)' // (7) closing tag
 + ')', 'i')
@@ -182,7 +182,7 @@ const createParagraph = (listInterrupt: RegExp) => edit(_paragraph)
   .replace('blockquote', ' {0,3}>')
   .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
   .replace('list', listInterrupt)
-  .replace('html', ' {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
+  .replace('html', ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
   .replace('tag', _tag) // pars can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
@@ -235,7 +235,7 @@ const gfmTable = edit(
   .replace('code', '(?: {4}| {0,3}\t)[^\\n]')
   .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
   .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]') // any bullet ends the table rows
-  .replace('html', ' {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
+  .replace('html', ' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)')
   .replace('tag', _tag) // tables can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
@@ -251,7 +251,7 @@ const blockGfm: Record<BlockKeys, RegExp> = {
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

The fix held. I couldn't break it with my own inputs.

I built with `npm run build:esbuild` and ran the probe script `.crew/probe/a.mjs` with `{silent:true}`. It covered 22 inputs.

- **Reported cases:** the `<div\t…>`, `<TABLE\t…>`, `<div\t\nclass>` and blockquote variants stay raw HTML, with `*stays raw*` left unrendered.
- **Nesting:** a `<div\t…>` block inside a list item also stays raw.
- **Other tab-followed tags:** `<div\t>`, `<div\t/>`, `</div\t>`, `<pre\t…>` and `<script\t…>` all behave as HTML blocks.
- **Interrupting a paragraph:** `text\n<div\t…>` and `a\n<p\t>` split the paragraph correctly. A `<div\tx>` line after a table also ends the table.
- **Inputs that must not change:** `<divx\tclass>` and `<custom\tx>` are not block tags, so they still parse as a paragraph with inline HTML. `<span\t…>` stays inline too. `<div class>` with a space behaves as before. A line holding only `<div` at end of line is a raw block, which matches CommonMark. `<div\v x>` (vertical tab) is not treated as a tag boundary, which also matches the spec.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` both exit 0, with 1939 unit tests passing and 0 failing.

The build rewrote the git-ignored files under `lib/`. I changed nothing else outside `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 48 s.
