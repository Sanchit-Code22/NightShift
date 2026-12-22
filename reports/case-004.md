# Report: case-004

Run: case-004-20261222174338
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
I fixed the bug: all your example headings now come out as expected.

**Cause:** in `src/rules.ts`, the setext heading regex (`lheadingCore`) detected the blank line that ends a heading with `\s*?\n`. In JavaScript, `\s` also matches Unicode whitespace such as non-breaking space, ideographic space (U+3000) and U+FEFF. A line holding only one of those was treated as blank, which split the heading into two paragraphs or a paragraph plus an `<h2>`. CommonMark counts a line as blank only if it is empty or has just spaces and tabs.

**Fix:** the lookahead is now `[ \t]*\n`. This one line covers both the standard and GFM heading rules. Pedantic mode uses its own rule and is unchanged.

**Checks:** after `npm run build:esbuild`:
- `.crew/repro.mjs` passed.
- Spec tests passed (2075/2075).
- Unit tests passed (291/291).
- `npm run lint` printed no errors.

I didn't run the type, UMD/CJS or docs parts of `npm test`. No test files were changed.

I reran the build, spec tests, unit tests and lint as a single `&&` chain with no pipes, and it exited 0. That confirms the results in my answer above; the fix to `src/rules.ts` is unchanged.

## Fix
Branch crew/case-004-20261222174338, commit 032d903a24608e14eba1ea903058075fe458a315.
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

I couldn't break the fix for the reported behaviour. The one-line change in `src/rules.ts` means only lines of spaces or tabs now count as blank inside a setext heading.

**What I ran**
- The original repro passes after `npm run build:esbuild`.
- Spec tests (2075/2075) and unit tests (291/291) pass.
- I fuzzed 300,000 random documents in GFM, non-GFM and pedantic modes, comparing against a pre-fix copy. I made that copy by reverting the regex in the built bundle. markdown-it was the CommonMark reference, compared with whitespace ignored.
- No output went from matching the reference to not matching it.
- CRLF and CR line endings, lists and blockquotes behaved correctly, and my timing inputs showed no slowdown.

**Remaining quirks (not counted as breaking the fix)**
- **U+2028 and U+2029:** `"first\n\u2028\nlast\n===\n"` still gives a paragraph instead of an `<h1>`. The pre-fix copy does the same, as does `"a\u2028b\n===\n"`, so this is a separate, older limitation.
- **Trailing Unicode space:** `"first\n\u00a0\n---\n"` now gives `<h2>first</h2>`. markdown-it keeps the newline and non-breaking space inside the heading; marked trims them off. It's still closer than the old `<p>first</p><h2></h2>`.
- **Form feed:** `"b\\\n\f\n="` now gives `<h1>b\</h1>` with a literal backslash, where markdown-it gives a `<br />`. The old output was a paragraph, so neither matched.
- **Pedantic mode changes too:** `"intro\nfirst\n\u00a0\nlast\n---\n"` used to give `<p>intro\nfirst</p>` and now splits it into `<p>intro</p><p>first</p>`. The same input with an ordinary word in place of the non-breaking space already split this way before the fix.

I changed no tracked files. My scripts are in `.crew/probe/`, including the generated `old.mjs`. The build also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

No further check is needed. The only files written after the spec and unit tests passed are my probe scripts in `.crew/probe/` (plus the `old.mjs` they generate), and I ran thos

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 147 s.
