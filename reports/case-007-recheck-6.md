# Report: case-007

Run: case-007-20261223112441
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
expected: "<h1>``` `</h1>\n<h2>foo\n```a`b</h2>\n<ul>\n<li>foo\n``` `</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h2>bar\n``` `</h2>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li>baz\n``` `\nqux</li>\n</ul>\n"
actual:   "<p>``` `\n===</p>\n<p>foo\n```a`b</p>\n<hr>\n<ul>\n<li>foo</li>\n</ul>\n<p>``` `</p>\n<p>paragraph</p>\n<ul>\n<li>bar\n``` `<hr>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li>baz</li>\n</ul>\n<p>``` `\nqux</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is e6b37f2477; older ones cannot be built).

## Cause
The repro now passes and all existing tests pass (2067 pass, 0 fail). I didn't run lint or the type checks.

**Cause:** A backtick fence whose info string contains a backtick, like ``` ` ```, isn't a fence in CommonMark. Two regexes in `src/rules.ts` still treated it as one:
- The `lheading` and `lheadingGfm` rules let it interrupt a setext heading's text.
- `other.fencesBeginRegex` let it end a list item in `Tokenizer.list`.

**Fix:** In both places, a backtick fence now has to have no backtick in its info string. I added `(?=[^`\n]*(?:\n|$))` after the three backticks, the same lookahead the `fences` and paragraph rules already use.

The fix is in and checked. `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` ran as one chain and exited 0, so the spec tests, unit tests and `.crew/repro.mjs` all pass. I didn't run lint or the type checks.

The change is in `src/rules.ts`. The setext-heading rules (`lheading` and `lheadingGfm`) and `other.fencesBeginRegex` (used in `Tokenizer.list`) now only treat a backtick fence as a fence when its info string has no backtick.

## Fix
Branch crew/case-007-20261223112441, commit 77dae2abf9e632d51759f2781ec6d929a59c7fd9.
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
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: error: non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permission-mode auto-approve-ask allows each request once without saving rules, and a matching Per

## Tirion permissions
- second-opinion (run 2): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 2. Active time: 49 s.
