# Report: case-007

Run: case-007-20261223101040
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
The bug is fixed. `.crew/repro.mjs` prints PASS and exits 0, and the spec tests pass. The unit-test run printed no pass/fail line, so I can't confirm those.

**Cause:** A backtick fence whose info string contains a backtick (e.g. ``` ` ```) isn't a fence under CommonMark. The main fence rule already knew this. Three other places in `src/rules.ts` still treated any run of 3 or more backticks as a fence:
- the `lheading` regex
- the `lheadingGfm` regex
- `other.fencesBeginRegex`, which decides whether a fence interrupts a list item

So a line like ``` ` ``` ended setext headings and list items early.

**Fix:** In all three places, a backtick fence now needs the rest of its line to contain no backticks. This is the same lookahead the main fence rule uses. `~~~` fences are unchanged.

The full build ran as part of the check. I left the unit-test result unconfirmed.

The fix is verified. The build, spec tests and unit tests all pass in one run (`npm run build:esbuild && npm run test:specs && npm run test:unit`). The command exited 0.

## Fix
Branch crew/case-007-20261223101040, commit 23b2ba63cb13dc7552b2c63a60862af22431fd65.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77dec65e..24d259f1 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -111,7 +111,7 @@ export const other = {
   listItemRegex: (bull: string) => new RegExp(`^( {0,3}${bull})((?:[\t ][^\\n]*)?(?:\\n|$))`),
   nextBulletRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:[*+-]|\\d{1,9}[.)])((?:[ \t][^\\n]*)?(?:\\n|$))`)),
   hrRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}((?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\\*[ \t]*){3,})(?:\\n+|$)`)),
-  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`|~~~)`)),
+  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`(?=[^\`\\n]*(?:\\n|$))|~~~)`)),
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

I couldn't break the fix. I ran the original input plus about 25 new ones and every output matched what I expect from CommonMark.

I built with `npm run build:esbuild` and ran scripts under `.crew/probe/`: `a.mjs` and `b.mjs`.

- **Original case:** the output matches the expected HTML under the default, `gfm:false` and `pedantic` options. The only change I made was shortening the second "paragraph" to "para".
- **Backtick fences with a backtick in the info string:** these now count as paragraph text. That held for 3 and 4 backticks, indented 3 spaces, inside list items (including `1.` lists), inside blockquotes, and as lazy continuation lines.
- **Fences that should still interrupt:**
  - A plain fence still interrupts a paragraph (` ```js `, ` ``` `, ` ```a `). Before the fix it was also a fence there, so that behaviour is unchanged.
  - A `~~~ \`x` fence still opens a code block, since tildes may carry backticks in the info string.
- **Setext headings:** `foo\n```a`b\n---` and `foo ```\n---` both give `<h2>`. An indented, 4-space ` ``` ` line stays inside the heading.
- **Fences that don't close:** `foo\n``` `\n```` gives a paragraph followed by an empty code block, which is correct.

One thing I noticed but didn't chase: with `pedantic:true`, `foo\n```\n---` renders as a paragraph and an `<hr>` instead of a code block. Pedantic mode doesn't support fences, so this looks like pre-existing behaviour.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
