# Report: case-007

Run: case-007-20261222213005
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
The repro now passes (`node .crew/repro.mjs` exits 0). `npm run test:specs` and `npm run test:unit` both exit 0; the unit run reported 2067 passing and 0 failing. I didn't run lint, the type check or the other `npm test` steps.

**Cause:** A backtick fence line can't have a backtick in its info string, so ``` ` `` isn't a fence opener. `src/rules.ts` already applied that rule in the main fence, paragraph and table patterns. Two other patterns didn't:
- **Setext heading rule:** the fence pattern that decides whether a line can interrupt a setext heading (`lheading`, `lheadingGfm`) accepted any ``` line.
- **List-item scan:** `fencesBeginRegex` is used by the list tokenizer when scanning item lines. It also accepted any ``` line.

So ``` ` `` followed by `===` wasn't treated as a heading, and ``` ` `` ended list items early.

**Fix:** In `src/rules.ts`, I changed those three patterns to match ``` only when the rest of the line has no backtick. This is the same lookahead the other fence patterns use.

## Fix
Branch crew/case-007-20261222213005, commit ccd9c955abcb397859946bc6ec6da8ed819837d1.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77dec65e..596848b4 100644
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
+  .replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*\n)|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt
@@ -161,7 +161,7 @@ const lheading = edit(lheadingCore)
 const lheadingGfm = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph
-  .replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/) // fenced code blocks can interrupt
+  .replace(/fences/g, / {0,3}(?:`{3,}(?=[^`\n]*\n)|~{3,})/) // fenced code blocks can interrupt
   .replace(/blockquote/g, / {0,3}>/) // blockquote can interrupt
   .replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/) // ATX heading can interrupt
   .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/) // thematic break can interrupt

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran the probe in `.crew/probe/a.mjs`. The reported input now gives the expected output exactly.

I also tried 14 new inputs. Each one matched what CommonMark gives:
- **Real fences:** a real fence followed by `===` or containing `---` still works.
- **Tilde fences:** tilde fences with a backtick in the info string still open as fences.
- **Paragraph continuation:** `foo` followed by a line like ``` ` ``` stays a paragraph, and so does the line after it.
- **List items:** a backtick fence line directly after a list item still opens a fence.
- **Blockquote:** ``` ` ``` then `===` inside a blockquote gives an h1.
- **Longer fences:** a four-backtick fence line followed by `===` gives an h1.
- **Short runs:** a two-backtick run followed by `===` gives an h1.
- **Inline code:** a code span that spans the fence-looking line still renders as code.
- **Blank line:** a fence-looking line followed by a blank line and a real fence gives a paragraph, then the fence.

`git diff` shows no uncommitted changes under `src/`, so I couldn't read the fix itself. These results come from the built bundle only.

VERDICT: HOLDS

The only file I changed after the last build is the probe script `.crew/probe/a.mjs`. I ran it with `node .crew/probe/a.mjs` after the build, and it exited 0 with the output I reported. No source, test or `lib/` file was edited by hand. The build rewrote the git-ignored files in `lib/`. I didn't run `npm test`, because the task was a probe-only second opinion and I didn't edit tests or source.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 48 s.
