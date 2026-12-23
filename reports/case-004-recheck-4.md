# Report: case-004

Run: case-004-20261223085116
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
expected: "<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n　\nlast</h2>\n<h1>first\n　\nlast</h1>\n<h2>first\n﻿\nlast</h2>\n<h1>first\n﻿\nlast</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n"
actual:   "<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n　</p>\n<h2>last</h2>\n<p>first\n　\nlast\n===</p>\n<p>first\n﻿</p>\n<h2>last</h2>\n<p>first\n﻿\nlast\n===</p>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 6e96fa7bbc; older ones cannot be built).

## Cause
The bug was in the setext-heading regex in `src/rules.ts` (`lheadingCore`). The repro now exits 0 and prints "PASS: output is as expected". `npm run test:specs` passed all 2075 tests. I did not see any output from `npm run test:unit`: my `grep` for its summary line matched nothing, so I can't say whether it passes. I didn't run lint or type checks.

**Cause:** The regex that decides which lines can continue a heading's text used `\s*?\n` to detect a blank line. In JavaScript, `\s` also matches non-ASCII whitespace such as NBSP, ideographic space and BOM. A line containing only one of those characters was therefore treated as blank. That ended the heading text early. The result was the wrong `<p>` plus `<h2>` split, and `===` underlines were left as literal text. Per CommonMark, only spaces and tabs count as blank.

**Fix:** I changed `\s*?\n` to `[ \t]*\n` in that lookahead.

The build, spec tests and unit tests now pass. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own and it exited 0. That also covers the unit tests I couldn't confirm last time.

The fix is the one in my earlier answer: in `src/rules.ts` I changed the setext-heading lookahead from `\s*?\n` to `[ \t]*\n`. I didn't run lint or the type check.

## Fix
Branch crew/case-004-20261223085116, commit ec6bce4a15352dc57f1963b34d99a011ebc7b424.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index aee674be..5fbe4c7f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -149,7 +149,7 @@ const _htmlInterrupt = edit(' {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:scrip
 // The underline may end with spaces or tabs (CommonMark §4.3). Internal
 // spaces or tabs still fail to match, and more than three spaces of indent
 // still do not.
-const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
+const lheadingCore = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?![ \t]*\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
 const lheading = edit(lheadingCore)
   .replace(/bull/g, bullet) // lists can interrupt
   .replace(/blockCode/g, /(?: {4}| {0,3}\t)/) // indented code can start a block but cannot interrupt a paragraph

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it with any input that was a real regression.

I rebuilt with `npm run build:esbuild`. `npm run test:specs` and `npm run test:unit` both passed (2075 unit tests, 0 failures). The fix changes the continuation guard in `lheadingCore` from `\s*?\n` to `[ \t]*\n`.

**What I probed**, with `{renderExact:true,silent:true}`, `gfm:false`, `breaks:true` and some `pedantic` runs. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.
- **Middle line:** I put each of these between `first` and `last`, with `---` or `===` after: NBSP, ideographic space, BOM, en-space, NEL, form feed, vertical tab, zero-width space, an empty line, and a line of ASCII space and tab.
  - The non-ASCII-whitespace characters, form feed and vertical tab gave one `<h2>` or `<h1>` containing the whole text, as expected.
  - An ASCII space or tab line, or an empty line, gave `<p>first</p>` followed by the heading.
- **Underline variants:** I tried `---`, `===`, `----`, a leading space, three leading spaces, trailing space or tab, and `- - -`.
  - `- - -` gives a paragraph plus `<hr>`.
  - `a\n--- x` and `Foo\n= =` stay as text.
  - A space-only line before `---` gives `<h2>a</h2>`. That was correct before the fix too.
- **Containers and line endings:** I tried a blockquote, a list item and CRLF, and the results were sensible.

**Two oddities, neither caused by the fix:**
- A line containing only U+2028 (LINE SEPARATOR) between the two text lines breaks the heading. This is because `.` in the regex doesn't match U+2028 or U+2029, and the `.` is unchanged by the fix. I didn't compare against the pre-fix build. It's outside the reported cases.
- With `pedantic`, a line containing only NBSP gives `<p> </p>`. It uses a separate pedantic regex that the fix didn't touch.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
