# Report: case-007

Run: case-007-20261223161503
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
Fixed: the repro prints PASS and exits 0, and the spec suite passes (2067 tests, 0 failures). I didn't read the unit-test output, because my grep filter didn't match it.

**Cause:** a backtick fence can't have a backtick in its info string, so ```` ``` ` ```` isn't a fence. The `fences` rule already handled this, but three other regexes in `src/rules.ts` still treated any run of three backticks as a fence:
- the `lheading` pattern
- the `lheadingGfm` pattern
- `fencesBeginRegex`, which decides when a list item is interrupted

That stopped those lines from being read as setext heading content (`===`, `---`), and from being kept inside list items.

**Fix:** all three now use the same lookahead as `fences`: ```` `{3,}(?=[^`\n]*(?:\n|$)) ````, or `~{3,}`. Tilde fences are unchanged, except that `fencesBeginRegex` now accepts four or more tildes where it previously matched only three.

I didn't run the lint, type or recheck scripts, and I didn't add a spec test.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the build, spec tests and unit tests all pass. The repro also printed PASS earlier.

The cause and fix are as I described before. Three regexes in `src/rules.ts` accepted a backtick fence with a backtick in its info string: `lheading`, `lheadingGfm` and `fencesBeginRegex`. They now use the same lookahead as `fences`.

## Fix
Branch crew/case-007-20261223161503, commit a7e7f02d0bdbf514eae9d4b3bcc3d0f6a209041e.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77dec65e..f490d22b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -111,7 +111,7 @@ export const other = {
   listItemRegex: (bull: string) => new RegExp(`^( {0,3}${bull})((?:[\t ][^\\n]*)?(?:\\n|$))`),
   nextBulletRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:[*+-]|\\d{1,9}[.)])((?:[ \t][^\\n]*)?(?:\\n|$))`)),
   hrRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}((?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\\*[ \t]*){3,})(?:\\n+|$)`)),
-  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`\`\`|~~~)`)),
+  fencesBeginRegex: cachedIndentRegex((indent: number) => new RegExp(`^ {0,${indent}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~{3,})`)),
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

I couldn't break the fix. The reported input now gives the expected output exactly.

I rebuilt with `npm run build:esbuild` and ran about 27 other inputs through `new Marked({silent:true})`. The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The same-line `\t` and non-breaking-space cases were not compared against a reference parser.

- **Backtick fences that still work:** fences with a plain info string (` ```js `, ` ``` a `, ` ``` ~ `) still interrupt a paragraph, a lheading underline or a list item as fences.
- **Backtick in the info string:** ` ``` ` followed by an info string containing a backtick is treated as text. That holds when it continues a paragraph, when it sits between a paragraph and a setext underline (`===`, `---`), and in list items, blockquotes, nested lists and ≥5-backtick fences. A `\t` or non-breaking space before the stray backtick also stays text.
- **Tilde fences:** `~~~ ` followed by a backtick is still a real fence with class `language-`` ` ``, as CommonMark requires.
- **Empty fences:** an empty fenced block after a paragraph still renders as an empty `<pre><code>`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
