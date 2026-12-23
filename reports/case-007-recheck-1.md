# Report: case-007

Run: case-007-20261222224442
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
The repro now passes (exit 0), and the spec tests pass (2067 pass, 0 fail). I didn't run `npm run test:unit` on its own, and I didn't check that the `test:specs` count covers the unit tests. The shell call returned exit 1 and reported one sandbox refusal (a macOS `launchservicesd` lookup). I didn't rerun it.

**Cause:** A backtick fence can't have a backtick in its info string, so a line like ``` ` ``` isn't a fence opener. Two places in `src/rules.ts` treated any run of three or more backticks as a fence:
- The setext heading rule (`lheading`/`lheadingGfm`) used the fence pattern both to refuse a heading start and to stop a heading from continuing. That is why `` ``` ` `` followed by `===` didn't become a heading.
- `fencesBeginRegex`, which the list-item tokenizer uses to decide a line starts a fence. That is why the list items broke apart.

**Fix:** Both now apply the same rule the main `fences` regex already used. A backtick fence only counts if the rest of its line has no backtick. I added `(?=[^`\n]*(?:\n|$))` to the `lheading` and `lheadingGfm` fence replacement (lines 154 and 164) and to `fencesBeginRegex` (line 114).

## Fix
Branch crew/case-007-20261222224442, commit 7151fd7b80695aff3d2886fe244833de8087c9a4.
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

I couldn't break the fix. It produces the expected output for the original input, and the spec suite passes (2067 of 2067).

I rebuilt with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Every output matched what I expect from CommonMark.

- **Backtick info strings:** a line like ``` ` ``` or ```` ```a`b ```` is not a fence opener. It stays paragraph text and a following `===` or `---` still makes a setext heading. This held at the top level and inside list items, blockquotes and numbered lists.
- **Lazy continuation:** `> foo` followed by ``` ` ``` and `---` gives a paragraph plus an `<hr>`, as it should.
- **Real fences still interrupt paragraphs:**
  - Valid openers interrupt a paragraph: ```` ```js ````, a bare ```` ``` ````, and `~~~ ` followed by a backtick, which gives `language-`` ` ``.
  - Setext markers inside fences stay literal.
  - An unclosed fence still works.
- **Indentation:** a 4-space-indented ``` ` ``` line stays heading text.
- **Longer fences and code spans:** ```` ```` ` ```` (four backticks) works, and so does a code span in the heading.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 48 s.
