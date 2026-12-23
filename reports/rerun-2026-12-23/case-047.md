# Report: case-047

Run: case-047-20261222222432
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
expected: "<div\tclass=\"x\">\n*stays raw*\n</div>\n<TABLE\tclass=\"x\"><tr><td>\n*stays raw*\n</td></tr></TABLE>\n<div\t\nclass=\"x\">\n*stays raw*\n</div>\n<blockquote>\n<div\tclass=\"x\">\n*stays raw*\n</div>\n</blockquote>\n"
actual:   "<p><div\tclass=\"x\">\n<em>stays raw</em></p>\n</div><p><TABLE\tclass=\"x\"><tr><td>\n<em>stays raw</em></p>\n</td></tr></TABLE><p><div\t\nclass=\"x\">\n<em>stays raw</em></p>\n</div><blockquote>\n<p><div\tclass=\"x\">\n<em>stays raw</em></p>\n</div></blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 28528ff259; older ones cannot be built).

## Cause
**Cause:** The HTML block rule for type 6 tags (`div`, `table` and so on) only accepted spaces after the tag name: `(?: +|\n|/?>)`. A tab after the tag name, as in `<div\tclass="x">`, didn't match. The block was then parsed as a paragraph with inline Markdown.

**Fix:** In `src/rules.ts`, I changed ` +` to `[ \t]+` in four places. These are the `html` block rule and the three paragraph, table and lheading interrupt patterns that reuse it.

`node .crew/repro.mjs` now passes, and `npm run test:specs` shows 1939 of 1939 passing. I didn't run the unit tests, lint or type checks.

The fix works. `npm run build:esbuild && npm run test:specs` ran on its own and exited 0, so the spec suite passes. I ran the repro in the earlier call and it printed "PASS: output is as expected". I haven't run the unit tests, lint or type checks.

## Fix
Branch crew/case-047-20261222222432, commit aca9a622d13879b0116c973d51629097bb0b213e.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..4cc9c68e 100644
--- a/src/rules.ts
+++ b/src/rules.ts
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
Verdict: BROKEN

The fix handles the reported input, but a close variant still comes out wrong.

**Fixed correctly.** The reported input now gives the expected output. These also render correctly:
- A tab, tabs plus a newline, and uppercase `<DIV\t\t…>` after the tag name.
- The same tag inside a blockquote, inside a list item, and interrupting a paragraph or a table.
- `gfm:false`.
- Non-tags such as `<divx\t…>`, which stay paragraphs.

**Still wrong.** A tab before an attribute on a type-7 (generic) tag alone on its line, such as `<span\tclass="x">`, is not treated as an HTML block. This is the same tab bug on the other path. The type-7 `attribute` pattern in `src/rules.ts` (the `html` rule, about line 174) still uses ` +` where it needs `[ \t]+`. The type-7 rule is the one that handles tags outside the `_tag` list. CommonMark treats the tab as attribute whitespace, so these should be raw HTML blocks.

Inputs that give a wrong output (the `\t` is a tab):
- `<span\tclass="x">\n*a*\n` gives `<p><span class="x"><em>a</em></p>`, but should be raw HTML with `*a*` unchanged.
- `<a\thref="x">\n*a*\n\nz` gives the same kind of wrong output, with `*a*` rendered as emphasis.

I didn't check whether this was already broken before the fix.

Also, `{pedantic:true}` replaces the tab with spaces inside the tag (`<div    class="x">`). That comes from pedantic mode's own handling, and I didn't compare it against the original behavior.

VERDICT: BROKEN — `<span\tclass="x">\n*a*\n` and `<a\thref="x">\n*a*\n\nz`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 50 s.
