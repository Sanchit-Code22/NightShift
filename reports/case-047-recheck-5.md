# Report: case-047

Run: case-047-20261223111304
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
Block HTML (type 6) start conditions only accepted a space after the tag name, not a tab. `<div\tclass="x">` therefore wasn't recognised as an HTML block and was parsed as a paragraph.

I changed ` +` to `[ \t]+` in the type-6 start patterns in `src/rules.ts`. That covers the main `html` rule, the `htmlBeginRegex` list helper, and the paragraph, GFM table and GFM block interrupt patterns.

`node .crew/repro.mjs` passes (exit 0) after `npm run build:esbuild`, and `npm run test:specs` passes. `npm run test:unit` shows 1939 passed, 0 failed. I didn't run lint, the type checks or the ReDoS scan.

The shell exit was 1 only because the sandbox refused one macOS Launch Services lookup. I can't tie that to any specific command, and every check above ran and passed.

## Fix
Branch crew/case-047-20261223111304, commit 6a3de45bf75cb0f9be553e481f294ff581a34373.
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

I couldn't break the fix.

I built with `npm run build:esbuild` and ran 18 probe inputs from `.crew/probe/p1.mjs`. I didn't run your exact multi-block input as a single string. I ran each of its four blocks separately instead.

- **Reported cases:** all four blocks (`<div\tclass>`, uppercase `<TABLE\t…>`, a tab then newline inside the tag, and the blockquote case) now output raw HTML, with `*stays raw*` left untouched.
- **Other tab placements:** `<div \t class>`, `<div\t>`, `<div\t/>`, `</div\t>`, a tab after `<pre` and after `<script`, `<div` followed by a newline, a bare `<div\t`, and 3-space-indented `<div\t`. All gave the expected output.
- **Contexts:** a list item containing `<div\t…>` and a `<div\t…>` after a paragraph line both gave the expected output.
- **No over-matching:** `<span\tclass>`, `<divx\t…>` and `<a\thref>` still parse as inline HTML inside a paragraph, with `*a*` rendered as `<em>`.
- **Existing suites:** `npm run test:specs` and `npm run test:unit` both passed. Unit tests: 1939 pass, 0 fail.

One thing to know: `git diff` showed no changes under `src/` when I checked. I tested the working tree's current built output, so the fix may already be committed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 45 s.
