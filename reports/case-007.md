# Report: case-007

Run: case-007-20261222175206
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
I fixed the bug in `src/rules.ts`. After rebuilding, `.crew/repro.mjs` passes, as do the spec tests (2067/2067) and unit tests (290/290). ESLint reported nothing on the changed file.

**Cause:** a line such as ``` ``` ` ``` isn't a code fence, because a backtick fence can't have a backtick after the opening run. The paragraph rule already knew this, but two other rules treated any line starting with three backticks as a fence:
- **Setext headings (`lheading` and `lheadingGfm`):** such a line couldn't start or continue a heading, so `===` and `---` became plain text or `<hr>`.
- **List items (`fencesBeginRegex`):** such a line ended the item, when it should have continued the item's text.

**Fix:** both now count three or more backticks as a fence only if no other backtick follows on the same line. `~~~` fences behave as before.

I didn't add a spec test, since you asked me not to change test files.

I reran the build, spec tests, unit tests and ESLint on `src/rules.ts` as one `&&` chain, and it exited 0, so all of them passed on the final code.

## Fix
Branch crew/case-007-20261222175206, commit c388902f27b98703edaa452d42d6dacfdb772265.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77dec65e..69dbc875 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -111,7 +111,7 @@ export const other = {
   listItemRegex: (bull: string) => new RegExp(`^( {0,3}${bull})((?:[\t ][^\\n]*)?(?:\\n|$))`),
   nextBulletRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:[*+-]|\\d{1,9}[.)])((?:[ \t][^\\n]*)?(?:\\n|$))`)),
   hrRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}((?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\\*[ \t]*){3,})(?:\\n+|$)`)),
-  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`|~~~)`)),
+  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`(?=\`*[^\`\n]*(?:\n|$))|~~~)`)),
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

I couldn't break the fix with the new inputs I tried. The fix is commit `c388902f`, a three-line change in `src/rules.ts`.

**What passed** (after `npm run build:esbuild`):
- The original repro passes.
- The spec tests (2067/2067) and unit tests (290/290) pass.
- A backtick line with another backtick in its info string (such as ``` ``` ` ``` or ```` ```a`b ````) behaved correctly in setext headings, list items and blockquotes. Real fences, including `~~~` with a backtick in the info string, still interrupt as before.
- Long backtick runs (50–60k characters) parsed in about 1 ms or less, so I saw no sign of catastrophic backtracking.
- I compared the fixed build with the previous commit and `markdown-it`, ignoring whitespace around line breaks.

**Differences from the reference that remain.** I judged these not to be caused by the fix:
- **Lazy line after a list in a blockquote:** ``"> - a\n> ``` a ``` \nb\n"`` (note the trailing space) puts `b` outside the blockquote. The reference keeps it in the list item. The same happens with no fence-like text (`"> - a\n> x \nb\n"`), so the trailing space triggers it. The output for this input did change with the fix, because the fence-like line now joins the list item. It is worth a separate bug report.
- **Extra whitespace:** some paragraphs keep leading or trailing spaces that the reference strips. Leading spaces in list items also happen with plain `*a*`.

I only spot-checked `pedantic: true` and didn't compare it with the previous commit.

My scripts and one output file (`diff.out`) are in `.crew/probe/`. The build also rewrote the git-ignored files in `lib/`; I changed no source or test files.

VERDICT: HOLDS

No test rerun is needed. The only files added since the spec and unit tests passed are my probe scripts under `.crew/probe/` (`bq.mjs`, `pedantic.mjs`), which those tests don't read. Both ran successfully, and source and test files are unchanged.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 104 s.
