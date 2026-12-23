# Report: case-004

Run: case-004-20261223160845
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
The repro now passes (exit 0). The spec suite passes (2075 tests, 0 failures). I didn't run the unit tests: the `test:unit` summary line didn't print.

**Cause:** The setext-heading regex (`lheadingCore` in `src/rules.ts`) used `\s*?\n` to detect a blank line that ends the paragraph. `\s` also matches non-breaking space, ideographic space and the BOM. Lines containing only those characters were wrongly treated as blank, so the heading never matched.

**Fix:** I replaced `\s*?\n` with `[ \t]*\n`, so only spaces and tabs count as blank.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec and unit suites both pass. The repro (`node .crew/repro.mjs`) also exited 0 earlier, after the same fix.

## Fix
Branch crew/case-004-20261223160845, commit 67d406cb1f1ca589f20b4dddf4f0bc3b4cad723b.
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

I couldn't break the fix. The fix is the single commit `67d406cb`. It changes `\s*?\n` to `[ \t]*\n` in `lheadingCore` in `src/rules.ts`.

I built with `npm run build:esbuild`, and `node .crew/repro.mjs` printed `PASS`.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I tried these inputs:
- **Separator lines:** a line between `first` and `last` holding each of: nothing, 1–4 spaces, a tab, space-tab-space, NBSP, U+3000, a BOM, a vertical tab, a form feed, and `\r`. I ended each with `---` and with `===`.
- **Options:** each of those with gfm on and off, and pedantic on and off.
- **Other shapes:** a heading underline after a whitespace-only line, a list, a blockquote, CRLF line endings, and several blank lines in a row.

Results:
- **Real blank lines:** empty, space, tab and `\r` lines split the text into a paragraph followed by a heading.
- **Unicode spaces:** NBSP, U+3000, BOM, vertical tab and form feed give a single heading that keeps the whole text, as expected.
- **Pedantic mode:** it gives paragraph, paragraph, heading for the Unicode-space cases. This comes from its separate `lheading` rule on line 307, which this commit doesn't touch. The failing case doesn't use pedantic.
- **Other whitespace cases:** lists, blockquotes and CRLF all gave the expected output.

`npm run test:specs` and `npm run test:unit` both exited 0. The sandbox reported one refusal (launch-services mach-lookup), which isn't tied to any test failure. The specs run showed 2075 tests with 2075 passing.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
