# Report: case-007

Run: case-007-20261223144520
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
expected: "<h1>``` `</h1>\n<h2>foo\n```a`b</h2>\n<ul>\n<li>foo\n``` `</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h2>bar\n``` `</h2>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li>baz\n``` `\nqux</li>\n</ul>\n"
actual:   "<p>``` `\n===</p>\n<p>foo\n```a`b</p>\n<hr>\n<ul>\n<li>foo</li>\n</ul>\n<p>``` `</p>\n<p>paragraph</p>\n<ul>\n<li>bar\n``` `<hr>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li>baz</li>\n</ul>\n<p>``` `\nqux</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is e6b37f2477; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0, and the spec suite passes (2067 tests, 0 failures). `npm run test:unit` printed nothing for my filter, so I don't know whether it passed. I didn't run lint, types or the full `npm test`.

**Cause:** A backtick fence whose info string contains a backtick isn't a fence, as in ` ``` ` `. Some regexes in `src/rules.ts` still treated any line starting with three backticks as a fence. The setext-heading rules (`lheading` and `lheadingGfm`) did this, so ` ``` ` ` stopped being able to continue a paragraph or be underlined with `===`. The list-item check `fencesBeginRegex` did the same, so such a line ended a list item early.

**Fix:** In `src/rules.ts` I gave all three the same condition the main `fences` rule already has. A backtick fence only counts if the rest of its line has no backtick. Tilde fences are unchanged.

The bug is fixed, and `npm run build:esbuild && npm run test:specs && npm run test:unit` now passes with exit 0. I didn't run lint, types or the full `npm test`. The earlier `node .crew/repro.mjs` run printed PASS and exit 0.

**Fix:** I gave all three the same condition the main `fences` rule already has. A backtick fence only counts if the rest of its line has no backtick. Tilde fences are unchanged.

## Fix
Branch crew/case-007-20261223144520, commit 53dc778c527e7e67223800d2aa7c8f4a0215df0b.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77dec65e..c4d1e364 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -111,7 +111,7 @@ export const other = {
   listItemRegex: (bull: string) => new RegExp(`^( {0,3}${bull})((?:[\t ][^\\n]*)?(?:\\n|$))`),
   nextBulletRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:[*+-]|\\d{1,9}[.)])((?:[ \t][^\\n]*)?(?:\\n|$))`)),
   hrRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}((?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\\*[ \t]*){3,})(?:\\n+|$)`)),
-  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`|~~~)`)),
+  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~~~)`)),
   // an ATX heading needs a space (or the end of the line) after the hashes, so a line
   // like `#tag` does not end a list item; pedantic mode accepts it as a heading
   headingBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}#{1,6}(?:\\s|$)`)),
@@ -151,7 +151,7 @@ const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)(
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
-  .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
+  .replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
@@ -161,7 +161,7 @@ const lheading = edit(lheadingCore)
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
-  .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
+  .replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it and ran about 25 new inputs with `gfm` on and off, using `{silent:true}`.

- **Reported input:** it now matches the expected output.
- **Real fences still interrupt:** a paragraph or list item followed by a fence with a clean info string still opens a code block. This held for `` ```js ``, a bare `` ``` ``, `~~~ a`b` and `1. a` followed by `` ```ab ``.
- **Backtick in the info string:** a fence line like `` ``` ` `` or `` ```a`b `` doesn't interrupt a paragraph, a list item or a blockquote line. The same holds for setext headings, with 3 or 4 backticks and 0 or 3 spaces of indent.
- **Table rows:** a `` ```a`b `` row in a table is treated as a cell. A `` ```ab `` row ends the table and opens a code block.
- **Indented fence-like text:** it stays inside the setext heading.
- **Nested list:** in `- a\n  - b\n  ``` `\n  ---`, the fence line stays in item b and the `---` becomes an `<hr>`. I didn't check that against CommonMark.

My scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The build rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 66 s.
