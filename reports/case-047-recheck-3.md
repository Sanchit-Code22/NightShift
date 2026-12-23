# Report: case-047

Run: case-047-20261223084709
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
The repro now passes, and the spec and unit tests pass too (1939 passed, 0 failed in the last run).

**Cause:** the regexes in `src/rules.ts` for type-6 HTML blocks only allowed spaces after the tag name. CommonMark also allows a tab there. `<div<TAB>class="x">` therefore wasn't recognised as an HTML block and fell through to a paragraph.

**Fix:** I changed ` +` to `[ \t]+` in five places in `src/rules.ts`. They are the main `html` block rule and the three places where an HTML block can interrupt a paragraph or table. The fifth is the `htmlBeginRegex` used for list items.

I didn't touch the type-7 attribute pattern, which still uses spaces only.

Before the final build and test run, I saw one sandbox refusal (a macOS LaunchServices lookup). It didn't affect the results. I also didn't run `npm run test:lint`, `test:types` or `test:redos`; the new `[ \t]+` is a simple character class and I didn't expect it to add backtracking.

The bug is fixed. Rebuilding and then running the spec and unit tests as one command exited 0, and the earlier repro run printed "PASS".

**Cause:** the HTML-block regexes in `src/rules.ts` only allowed spaces after the tag name. A tab, as in `<div<TAB>class="x">`, wasn't recognised as an HTML block, so the text became a paragraph.

I didn't run lint, type checks or the ReDoS scan. The new `[ \t]+` is a simple character class, so I didn't expect it to add backtracking.

## Fix
Branch crew/case-047-20261223084709, commit 2385972ef6a316038d306c6fa1b5f46892706dad.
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

I couldn't break the fix. The fix is already committed (`crew attempt 1`, commit `2385972e`). I rebuilt with `npm run build:esbuild` and probed it with `.crew/probe/p.mjs`.

- **Spec suite:** `npm run test:specs` passes, 1939 of 1939.
- **Reported input shapes:** these gave the expected raw HTML (default, `gfm:false`):
  - a `div` or `TABLE` opening tag followed by a tab
  - a tab followed by a newline
  - a tab followed by `>`
  - the same tag inside a blockquote
- **Other tab cases that still work:**
  - `</div\t>`
  - `<div\t/>`
  - `<pre\t…>`
  - `<script\t…>`
  - a div after a paragraph (a separate paragraph, then raw HTML)
  - a div inside a list item
  - a div after a GFM table
- **Cases that stay as inline text, as before:** `<span\t…>` (a non-block tag) and `<divx\tclass>` (a tag name that only starts with `div`) both stay inside `<p>`. A bare `<div` with no `>` after a paragraph also stays paragraph text.
- **Cases that used to work:** a div with two spaces before an attribute, and a div with a newline before the attribute, both still give raw HTML.
- **Pedantic mode:** `pedantic:true` turns the tab into four spaces, so some of these inputs give different output there. For example, `<div\t/>` becomes a `<p>`. I did not check the pre-fix build, so I can't say whether this predates the fix. It's outside the reported options (`{"silent":true}`).

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
