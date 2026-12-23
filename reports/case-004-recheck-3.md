# Report: case-004

Run: case-004-20261223073725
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
The bug is fixed. `.crew/repro.mjs` now passes, and the 2075 spec and unit tests pass.

**Cause:** the setext-heading regex in `src/rules.ts` (`lheadingCore`) ended a heading's continuation lines at any line that looked blank. It tested this with `\s*?\n`, and `\s` also matches non-breaking space, ideographic space and the BOM. So a line holding only one of those characters was treated as a blank line, which broke the heading.

**Fix:** I changed that lookahead to `[ \t]*\n`, so only lines made of spaces and tabs count as blank. Lines holding only a Unicode space character now stay inside the heading.

I didn't run the lint, types or UMD/CJS checks.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the build, the spec tests, the unit tests and the repro script.

## Fix
Branch crew/case-004-20261223073725, commit 5a9bb4518e8cfa335c6790088b8790119d906813.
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

The fix handles every whitespace line in the reported input. It breaks on one nearby input: U+2028 and U+2029. These are non-blank text under CommonMark, so they should behave like NBSP.

I ran the built bundle (`npm run build:esbuild`) with `{renderExact:true,silent:true}`. The probe scripts are `.crew/probe/a.mjs`, `b.mjs` and `c.mjs`.

**Handled correctly:**
- NBSP, U+1680, U+2000, U+2005, U+200A, U+202F, U+205F, U+3000, U+0085, U+FEFF, `\u00a0 ` and `\u00a0\t` give `<h2>`/`<h1>` containing the whole text, in both `gfm:true` and `gfm:false`.
- A plain space-only line, a tab-only line, ` \t `, and an empty line still give `<p>first</p>` followed by the heading.
- CRLF input, a preceding `a\n---` heading, and `first\n \n---` all behave as expected.

**Breaks:** a line holding only U+2028 or U+2029 between `first` and `last`:
- `"first\n\u2028\nlast\n---\n"` gives `<p>first\n\u2028</p>\n<h2>last</h2>\n`. It should be one `<h2>first\n\u2028\nlast</h2>`.
- `"first\n\u2028\nlast\n===\n"` gives `<p>first\n\u2028\nlast\n===</p>\n`. It should be an `<h1>`.
- U+2029 behaves the same.
- With `gfm:false`, `---` gives `<p>…</p><hr>` instead of an `<h2>`, and `===` gives the same `<p>` as above.

The likely cause is that `lheadingCore` in `src/rules.ts` matches line content with `.`, which does not match U+2028 or U+2029 in JS regex. I did not check the pre-fix behavior, and I changed no files besides the probe scripts.

VERDICT: BROKEN — `first\n\u2028\nlast\n---\n`, `first\n\u2028\nlast\n===\n`, and the same two with `\u2029`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
