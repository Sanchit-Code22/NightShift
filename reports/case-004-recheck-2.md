# Report: case-004

Run: case-004-20261222234219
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
**Cause:** The setext-heading regex (`lheadingCore` in `src/rules.ts`) used `\s*?\n` to detect a blank line that ends the paragraph. `\s` also matches non-ASCII whitespace such as NBSP, U+3000 and the BOM. A line holding only one of those was therefore treated as blank, and the heading was cut short.

**Fix:** I changed that check to `[ \t]*\n`. Now only lines of spaces or tabs count as blank, and the other whitespace characters stay inside the heading text.

I rebuilt with `npm run build:esbuild`. `node .crew/repro.mjs` now prints PASS and exits 0. The spec suite (2075 tests) and the unit tests (291) all pass. I didn't run lint, the type check or `npm test`.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` passed with exit code 0. The earlier results stand: the fix works and the repro passes.

## Fix
Branch crew/case-004-20261222234219, commit 769e238f1244e260b485d504d4ca18466a1830e3.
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

The fix holds. I rebuilt with `npm run build:esbuild` and ran a probe script, `.crew/probe/a.mjs`.

- **Plain blank lines:** A blank line made of spaces or tabs gives `<p>first</p>` then `<h2>last</h2>` (or `<h1>` for `===`). That includes ` `, `\t`, ` \t ` and two spaces. A CRLF line (`\r`) gives the same.
- **Non-blank whitespace characters:** U+3000, U+FEFF, U+00A0, U+2003, U+200B, `\f` and `\v` are not blank under CommonMark. Each gives a single `<h2>` or `<h1>` containing `first\n<char>\nlast`. That matches the expected output. I couldn't tell which characters the first eight cases in your input use, so I tried several space-like ones.
- **Surrounding contexts:** These all behaved correctly.
  - `a\n \nb\n---\n\nc` gives a paragraph, an `<h2>` and a paragraph.
  - `- a\n \n b\n---` gives the list, then an `<h2>`.
  - `> a\n>  \n> b\n---` gives the blockquote, then an `<hr>`.
  - `a\n \n---` gives a paragraph and an `<hr>`.
  - `a\n \n===` gives two paragraphs.
  - `a\n \n \nb\n---` gives a paragraph and an `<h2>`.

I did not run the repo's test suite.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 50 s.
