# Report: case-047

Run: case-047-20261223095639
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
**Cause:** Block HTML start condition 6 (e.g. `<div>`, `<table>`) only accepted spaces after the tag name. A tab after the name, as in `<div	class="x">`, wasn't recognised as an HTML block, so the text became a paragraph with inline markup.

**Fix:** In `src/rules.ts` I changed ` +` to `[ \t]+` after the tag name. This covers the block `html` rule, the paragraph, table and GFM interrupt patterns, and `htmlBeginRegex`.

`.crew/repro.mjs` now exits 0, and `npm run test:specs` passes all 1939 tests. I didn't run the unit tests, lint or `test:redos`.

## Fix
Branch crew/case-047-20261223095639, commit db80b4541362b6dd388f454c42b438fdd40b9646.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..ff8e1d1b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -104,7 +104,7 @@ export const other = {
   pedanticHeadingBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}#`)),
   // a list item ends where a paragraph would be interrupted, so this mirrors the
   // html start conditions in the paragraph rule below; type 7 is excluded there
-  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
+  htmlBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:</?(?:${_tag})(?:[ \t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, 'i')),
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

The fix held. I built with `npm run build:esbuild` and ran 22 new inputs, all in `.crew/probe/a.mjs`. Every output was correct.

- **Original cases:** `<div\t…>`, `<TABLE\t…>`, and a tab followed by a newline inside the tag all stay raw. Raw HTML inside a blockquote and inside a list item also stays raw, with no `<p>` wrapping.
- **Interrupting a paragraph:** `<div\t…>` after a paragraph line starts an HTML block, so `para` becomes its own `<p>` and the block stays raw.
- **Other block types:** `<pre\t…>`, `<script\t…>`, `</div\t>` and a tag with no space before a newline stay raw. The 3 cases without a following blank line (`<div\t`, `<div\t\n*x*`, `</div\t>\n*x*`) all returned the input unchanged, as raw HTML.
- **After a table:** `<div\tx>` following a table row starts an HTML block and stays raw.
- **Non-block tags:** `<divx\t…>`, `<span\t…>`, `<a\t…>` and `<custom\t…>` still become inline HTML inside `<p>`, with `*x*` rendered as `<em>`. So the fix didn't over-match.
- **Tests:** `npm run test:specs` and `npm run test:unit` passed (1939 unit tests, 0 failures).

Rebuilding rewrote the git-ignored `lib/` files. I changed nothing else outside `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 44 s.
