# Report: case-004

Run: case-004-20261223143627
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
The bug was in the setext-heading regex in `src/rules.ts`. After my fix, `.crew/repro.mjs` passes and the other tests still pass: 2075 spec tests, and the unit run showed no failures.

**Cause:** The `lheading` continuation lookahead used `\s*?\n` to detect a blank line. `\s` also matches Unicode whitespace such as the no-break space, ideographic space and BOM. A line holding only those characters was therefore treated as blank, which ended the heading text early. CommonMark counts only spaces and tabs as blank.

**Fix:** I replaced `\s*?\n` with `[ \t]*\n` in `lheadingCore` (`src/rules.ts`, line 152).

**Checks:** I rebuilt with `npm run build:esbuild`, then ran `node .crew/repro.mjs` and `npm run test:specs`. I didn't run the lint, types or recheck scripts.

The shell result flagged one sandbox refusal (a macOS `launchservicesd` lookup). The repro and tests ran normally, so it doesn't look related.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. The repro script, which printed PASS in the earlier run, was not re-run in this one.

The cause and fix are unchanged. The setext-heading regex in `src/rules.ts` treated Unicode-only whitespace lines as blank, so I changed it to count only spaces and tabs as blank.

## Fix
Branch crew/case-004-20261223143627, commit d0b52e52e4cbf58f2fd252ab0842ccde4ad86959.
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

I couldn't break the fix.

I rebuilt with `npm run build:esbuild` and probed about 100 new inputs with `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The fix changes the `lheading` rule in `src/rules.ts`. The blank-line lookahead inside a setext heading went from `\s*?\n` to `[ \t]*\n`, so only spaces and tabs count as a blank line.

- **Reported cases:** A line holding only NBSP, em space, ideographic space or BOM now stays inside the heading, so the output is `<h2>first\n<ws>\nlast</h2>` and the `===` version gives `<h1>`. A line holding only a space, a tab or space-tab-space still ends the paragraph, and `last` becomes the heading.
- **Variants:** The same results hold with underlines `---`, `===`, `--`, `==`, `  ---`, ` ===`, `--- ` and `===<tab>`. They also hold for the other whitespace characters I tried: ZWSP, NEL, VT, FF, U+1680, and mixes like `NBSP+space` and `tab+ideographic space`.
- **Existing tests:** `npm run test:specs` passed 2075 of 2075 and `npm run test:unit` passed 291 of 291.

Some other outputs look odd, but I found no sign the fix caused them:
- A line holding only U+2028 stops the setext match, because the regex's `.` doesn't match U+2028. The original regex also used `.`.
- Inside list items, ZWSP and NEL separator lines keep the `last` line as part of the item rather than a new heading. That is the separate list-item code path, not the `lheading` rule.
- Inside a blockquote, `last` followed by `---` or `===` isn't treated as a heading, which is a separate rule.

I changed nothing in the repo except the probe scripts under `.crew/probe/`. The build rewrote the git-ignored `lib/` files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
