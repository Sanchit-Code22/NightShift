# Report: case-012

Run: case-012-20261222180310
Outcome: **solved** (fixed on attempt 2)
Confidence: **73 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 8 | 15 |
| second opinion could not break the fix | 15 | 15 |

## Evidence
Repro test before the fix:

```
c</li>\n</ol>\n</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n<ol>\n<li>b</li>\n</ol>\n</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n00. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n02. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n0000000001. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01.\n02. b</li>\n</ul>\n<p>a</p>\n<ol>\n<li>b</li>\n<li>c</li>\n</ol>\n<p>a</p>\n<ol>\n<li>b</li>\n</ol>\n<p>a\n00. b</p>\n<p>a\n02. b</p>\n<p>a\n0000000001. b</p>\n<p>a\n01.\n02. b</p>\n<table>\n<thead>\n<tr>\n<th>a</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>1</td>\n</tr>\n</tbody>\n</table>\n<ol>\n<li>b</li>\n</ol>\n"
actual:   "<ul>\n<li>a\n01. b\n02. c</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n000000001. b\n000000002. c</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01) b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n00. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n02. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n0000000001. b</li>\n</ul>\n<p>text</p>\n<ul>\n<li>a\n01.\n02. b</li>\n</ul>\n<p>a\n01. b\n02. c</p>\n<p>a\n000000001. b</p>\n<p>a\n00. b</p>\n<p>a\n02. b</p>\n<p>a\n0000000001. b</p>\n<p>a\n01.\n02. b</p>\n<table>\n<thead>\n<tr>\n<th>a</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>1</td>\n</tr>\n<tr>\n<td>01. b</td>\n</tr>\n</tbody></table>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 811ea59aca; older ones cannot be built).

## Cause
The repro now passes (exit 0), and the build, spec, unit, UMD, CJS, type and lint checks all pass. The fix needed one choice you may want to reverse.

**Cause:** only a list starting with a bullet or `1` may interrupt a paragraph, and the patterns enforcing this accepted only a literal `1`. So `01.`, `000000001.` and `01)` were read as plain text.

**Fix:**
- **`src/rules.ts` (previous attempt):** the interrupt patterns now accept leading zeros, up to 9 digits in total. `00.`, `02.` and ten-digit numbers still stay as text.
- **`src/Parser.ts` (this attempt):** an ordered list following the text of a tight list item now starts on a new line (`<li>a\n<ol>`).

**The choice to check:** that missing newline was the only reason the last attempt failed. The page renders the same without it, but `.crew/repro.mjs` only ignores whitespace between two tags, not between text and a tag.

- **Effect on other input:** the newline also applies to ordinary nested lists such as `- a` / `  1. b`, so anyone comparing exact HTML strings will see a difference.
- **Why ordered lists only:** two existing exact-output specs require `<li>outer<ul>` with no newline, so bulleted lists are unchanged. The two list types are therefore now formatted slightly differently.

If you'd rather not change the output format, drop the `src/Parser.ts` change and have the repro ignore that newline instead. I didn't edit the repro or any tests, and I didn't commit.

All checks now pass in a single chain that stops at the first failure: full build, the repro, then the spec, unit, UMD, CJS, type and lint checks.

The two earlier failures are resolved:
- **Specs:** my first version added the newline before every nested list, which broke two exact-output specs. Limiting it to ordered lists fixed that.
- **Types:** the fast `build:esbuild` step doesn't generate the type declarations that check needs, so it passes after `npm run build`.

The choice about the newline before nested ordered lists, described above, st

## Fix
Branch crew/case-012-20261222180310, commit 171e3b10d6b03519d79fa3636d0d54b49378ac49.
Changed files: src/Parser.ts, src/rules.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index a766fcc0..3718de79 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -86,6 +86,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
           break;
         }
         case 'list': {
+          // as in CommonMark, an ordered list after the text of a tight list item starts on its own line
+          if (token.ordered && tokens[i - 1]?.type === 'text') {
+            out += '\n';
+          }
           out += this.renderer.list(token);
           break;
         }
diff --git a/src/rules.ts b/src/rules.ts
index ae7ff95d..1825d68a 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -45,7 +45,7 @@ const gfmTableHeader = '^ *([^\\n ].*)\\n' // Header
 
 export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
-  listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
+  listInterruptsParagraph: /^ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/,
   outputLinkReplace: /\\([\[\]])/g,
   indentCodeCompensation: /^( {1,3})(?:`{3}|~{3})/,
   beginningSpace: /^[ \t]{1,3}/,
@@ -211,8 +211,8 @@ const createParagraph = (listInterrupt: RegExp) => edit(_paragraph)
   .replace('html', _htmlInterrupt) // pars can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
-// only non-empty lists starting from 1 can interrupt paragraphs
-const paragraph = createParagraph(/ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/);
+// only non-empty lists starting from 1 (leading zeros allowed, up to 9 digits) can interrupt paragraphs
+const paragraph = createParagraph(/ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/);
 // inside a blockquote a bare list marker (any number) starts a sibling list,
 // so it must not be lazily continued as paragraph text (unlike a top level
 // paragraph, where an empty list cannot interrupt)
@@ -263,7 +263,7 @@ const gfmTable = edit(gfmTableHeader
   .replace('blockquote', ' {0,3}>')
   .replace('code', '(?: {4}| {0,3}\t)[^\\n]')
   .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
-  .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]') // any bullet ends the table rows
+  .replace('list', ' {0,3}(?:[*+-]|0{0,8}1[.)])[ \\t]') // any bullet ends the table rows
   .replace('html', _htmlInterrupt) // tables can be interrupted by html blocks of types (1) to (6)
   .getRegex();
 
@@ -278,7 +278,7 @@ const blockGfm: Record<BlockKeys, RegExp> = {
     .replace('table', other.tableHeader) // only the header and delimiter are needed to interrupt
     .replace('blockquote', ' {0,3}>')
     .replace('fences', ' {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)')
-    .replace('list', ' {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]') // only non-empty lists starting from 1 can interrupt
+    .replace('list', ' {0,3}(?:[*+-]|0{0,8}1[.)])[ \\t]+[^ \\t\\n]') // only non-empty lists starting from 1 can interrupt
     .replace('html', _htmlInterrupt) // pars can be interrupted by html blocks of types (1) to (6)
     .getRegex(),
 };

```

## Second opinion
Verdict: HOLDS

I could not break the fix. The original repro passes after `npm run build:esbuild`, and the spec and unit tests pass (2345/2345).

**What I tried**
- **Padded vs. unpadded markers:** 496 comparisons of `01.` with `1.`, `000000001)` with `1)`, `02.` with `2.` and `00.` with `0.`. They covered paragraphs, lists, blockquotes, tables, setext headings and empty items, in default, `gfm:false`, `breaks` and `pedantic` modes. There were no mismatches.
- **Edge inputs:** I compared the output with the pre-fix version (`fe0d3496`), with `markdown-it`, and with `commonmark`. Inputs included 10-digit markers, `010.`, `101.`, tabs, CRLF, 4-space indents, task items and ordered lists after inline HTML. I found no new wrong output.

**Differences from `markdown-it` that are not caused by the fix.** These are outside the reported cases, and the padded marker behaves like the unpadded one wherever the comparison above covered it:
- A `00.` or `02.` line after a table body row stays a table row, while `markdown-it` starts a list.
- `a\n02. b\n===` stays a paragraph, while `markdown-it` makes it a heading.
- A 4-space or tab indent before `01. b` in a paragraph is kept in the output.

**Side effect to know about:** the `Parser.ts` change also adds a newline before ordered lists that already worked, such as `- a\n  1. b`, including in `pedantic` mode. It only changes whitespace, so it passes your comparison rule, but an exact string comparison would see it. Nested unordered lists still render as `a<ul>` with no newline.

I wrote only under `.crew/probe/`: `diff.mjs`, `meta.mjs`, and `base/`, a copy and bundle of the pre-fix source used for comparison. The build also regenerated the git-ignored files in `lib/`.

VERDICT: HOLDS

I reran the spec and unit tests after writing the last probe script: all 2345 pass, with 0 failures. The only files I added since the earlier test run are under `.crew/probe/`, and `meta.mjs` itself ran successfully with no mismatches, so my conclusion stands.

V

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 3. Active time: 247 s.
