# Report: case-007

Run: case-007-20261223074546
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
Fixed. The repro now passes, and the spec tests (2067) all pass. The unit-test run printed no pass/fail summary, so I haven't confirmed it passes. I also didn't run lint or the type check.

**Cause:** A backtick fence whose info string contains a backtick (for example ``` ` ```) isn't a code fence in CommonMark. Two places in `src/rules.ts` treated it as one anyway:
- The setext-heading regexes (`lheading` and `lheadingGfm`) used `` `{3,} `` for fences. Because of that, a paragraph line like ``` ` ``` was seen as the start of a fence, which stopped it from forming a heading with `===` or `---` below it.
- `other.fencesBeginRegex` is what ends a list item when a fence begins. It had the same flaw, so ``` ` ``` inside a list item cut the item short.

**Fix:** Both now require that a backtick fence has no further backtick on its opening line. This is the same lookahead `fences` and the paragraph rules already used: `` (?=[^`\n]*(?:\n|$)) ``. Tilde fences are unchanged.

I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, spec tests and unit tests all pass with the fix. Earlier the unit run printed no summary. This run confirms it by exit code only, because the output spilled to disk and I didn't read the counts. I still haven't run lint or the type check.

## Fix
Branch crew/case-007-20261223074546, commit 3fb19a7cbcbbbf77a3adeaaeb42d718ad87d772f.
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

I couldn't break the fix. The reported input now gives exactly the expected output.

I also ran about 27 new inputs against the rebuilt bundle, and every result matched CommonMark behavior:

- **Backtick fences with a backtick in the info string** (` ``` ` followed by ``a`b`` or `` ` ``) stay paragraph text. A following `===` or `---` correctly makes a heading, including inside a blockquote, inside a list item, and with 2-space indent. At 4-space indent it correctly becomes a code block.
- **Valid fences still work.** ` ```js `, ` ``` a `, a four-backtick fence, ` ```a~b `, fences in blockquotes and list items, and `` ~~~ a`b `` / `` ~~~ ` `` (a tilde fence may contain backticks in its info string) all render correctly.
- **Edge cases:**
  - A closing ` ``` ` after an invalid opener opens an empty code block, which is correct.
  - ` ``` ``` ` renders as a code span.
  - `` ```\` `` renders as ```` ```` ````.
  - A ``` ``` ` ``` line inside an open fence stays as code content.
  - A paragraph followed by a valid fence still interrupts correctly.

I didn't edit anything outside `.crew/probe/`, where the probe script is `a.mjs`. I did run `npm run build:esbuild`, which rewrote the ignored `lib/` bundle files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
