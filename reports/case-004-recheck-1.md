# Report: case-004

Run: case-004-20261222223900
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
The bug is fixed. `node .crew/repro.mjs` now prints PASS and exits 0, and all 2075 spec tests pass. The unit-test run printed no pass/fail counts, so I haven't confirmed it. The command's overall exit code was 1 and the shell flagged the result as inconclusive. That may come from the unit run, or from the build step, which I ran with its output discarded. I didn't investigate.

**Cause:** the setext-heading regex in `src/rules.ts` (`lheadingCore`) ended a paragraph at any line matching `\s*?\n`. `\s` also matches Unicode whitespace such as NBSP, U+3000 and U+FEFF, so a line holding only one of those was treated as blank. That split the paragraph, so the heading was never recognised.

**Fix:** I changed that check to `[ \t]*\n`, so only spaces and tabs count as a blank line. This matches the CommonMark definition and the other blank-line rules in the file.

The check is now confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as a single command, and it exited 0. So the build, spec tests and unit tests all passed with the fix, which removes the doubt from my earlier answer.

The fix itself is unchanged. In `src/rules.ts`, the setext-heading regex now treats only a line of spaces or tabs as blank.

## Fix
Branch crew/case-004-20261222223900, commit 7b253f4af6d1b7573a55277439bade729cf4e408.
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

I couldn't break the fix. I ran about 30 new inputs under both `gfm: true` and `gfm: false`, and every output matched what CommonMark expects.

Inputs I tried:
- **Line contents:** ASCII space, tab, mixed space and tab, NBSP, U+2003, U+3000 and U+FEFF (BOM) on the middle line, followed by `---` or `===`.
- **Line endings and ends:** CRLF line endings, and an underline with no trailing newline.
- **Underlines:** a trailing-space underline (`  ===  `), `--`, `- - -`, `--- -` and a four-space-indented `---`.
- **Containers:** the same shapes inside a blockquote, a bullet list and an ordered list.
- **Other blocks:** a fenced code block with a whitespace-only line, and an ATX heading before the case.
- **Run of blank lines:** blank lines before the text.

The tests under `test/` still pass: 2075 unit tests, and the spec run exited 0. I only checked the spec run's exit code, not its counts.

Results that match the expected output:
- A middle line of only spaces or tabs is a blank line, so it gives `<p>first</p>` followed by `<h2>last</h2>` or `<h1>last</h1>`.
- A middle line of NBSP, U+2003, U+3000 or U+FEFF is not blank, so the whole text becomes one heading.
- `- - -` and `--- -` give a paragraph and an `<hr>`, not a heading.
- Four-space-indented `---` stays paragraph text.

I did not run your full 20-case input as a single document. The whitespace characters may not have survived being pasted into the prompt, so I tested each case on its own.

My scripts are in `.crew/probe/`. Running `npm run build:esbuild` rewrote the git-ignored files in `lib/`. I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
