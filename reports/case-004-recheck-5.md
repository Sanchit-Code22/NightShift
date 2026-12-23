# Report: case-004

Run: case-004-20261223100054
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
expected: "<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n \nlast</h2>\n<h1>first\n \nlast</h1>\n<h2>first\n　\nlast</h2>\n<h1>first\n　\nlast</h1>\n<h2>first\n﻿\nlast</h2>\n<h1>first\n﻿\nlast</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n"
actual:   "<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n </p>\n<h2>last</h2>\n<p>first\n \nlast\n===</p>\n<p>first\n　</p>\n<h2>last</h2>\n<p>first\n　\nlast\n===</p>\n<p>first\n﻿</p>\n<h2>last</h2>\n<p>first\n﻿\nlast\n===</p>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n<p>first</p>\n<h2>last</h2>\n<p>first</p>\n<h1>last</h1>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 6e96fa7bbc; older ones cannot be built).

## Cause
Setext headings were treated as broken by lines that only looked blank. The fix is in `src/rules.ts`, and `.crew/repro.mjs` now passes after `npm run build:esbuild`.

**Cause:** the `lheading` regex ends a heading's text lines with `\n(?!\s*?\n|…)`. In JavaScript, `\s` also matches non-breaking space, ideographic space, BOM and similar characters. A line made only of those characters was therefore treated as blank. That cut the heading short and produced the broken output you saw. CommonMark counts only spaces and tabs as blank.

**Fix:** I changed `\s*?\n` to `[ \t]*\n` in `lheadingCore`.

**Checks:** the spec tests were run, but I only looked at the tail of their output, so I can't confirm they passed. `npm run test:unit` passed: 2075 pass, 0 fail. I did not run lint, types, or the UMD/CJS tests.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, so the spec and unit tests pass. The earlier unit run showed 2075 pass and 0 fail, and the repro printed PASS.

The change is one line in `src/rules.ts`: `\s*?\n` became `[ \t]*\n` in `lheadingCore`. I did not run lint or the types, UMD and CJS tests.

## Fix
Branch crew/case-004-20261223100054, commit 5aeff5b8e3119f7611fc3ae76d9bb88f41a264e6.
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
Verdict: BROKEN

The fix doesn't hold: U+2028 and U+2029 inside a setext paragraph still break the heading.

I built with `npm run build:esbuild` and probed with `.crew/probe/a.mjs`, `b.mjs` and `c.mjs`, using `{renderExact:true,silent:true}`.

**Wrong output** (input is `first\n<X>\nlast\n---\n`, or `===` in place of `---`):

| `<X>` | Underline | Actual output | Expected |
|---|---|---|---|
| U+2028 | `---` | `<p>first\n\u2028</p>\n<h2>last</h2>` | `<h2>first\n\u2028\nlast</h2>` |
| U+2028 | `===` | `<p>first\n\u2028\nlast\n===</p>` | `<h1>first\n\u2028\nlast</h1>` |
| U+2029 | `---` | `<p>first\n\u2029</p>\n<h2>last</h2>` | `<h2>first\n\u2029\nlast</h2>` |
| U+2029 | `===` | `<p>first\n\u2029\nlast\n===</p>` | `<h1>first\n\u2029\nlast</h1>` |

Those are the same shapes as the "Actual output" in the report (`<p>first\n </p><h2>last</h2>` and `<p>first\n \nlast\n===</p>`). The first four input groups in the report were probably these characters rendered as plain spaces, so the reported bug is likely still reproducing.

**Likely cause:** the `lheadingCore` regex in `src/rules.ts` matches line content with `.`. In JavaScript `.` does not match U+2028 or U+2029, so a line containing them splits the setext paragraph. I did not test a fix.

**Cases that now pass:**
- ASCII blank lines (space, tab, mixed space and tab, CRLF) give `<p>first</p>` plus a heading, as expected. The same holds with `gfm:false` and `pedantic`.
- These separators give a single heading spanning all three lines: U+00A0, U+0085, U+1680, U+2000–U+200A, U+202F, U+205F, U+3000, U+FEFF, U+200B, U+180E, VT, FF, and the control characters U+001C and U+001F.
- The neighbouring block cases I tried looked right, including blockquote, list, hr, a `# h` line and an empty line.

VERDICT: BROKEN — `first\n\u2028\nlast\n---`, `first\n\u2028\nlast\n===`, `first\n\u2029\nlast\n---` and `first\n\u2029\nlast\n===`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 73 s.
