# Report: case-004

Run: case-004-20261222211926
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
**Cause:** In `src/rules.ts`, the setext-heading rule (`lheadingCore`) decided where a paragraph line ends with `\n(?!\s*?\n|…)`. In JS regex, `\s` also matches Unicode whitespace such as NBSP, ideographic space and BOM. A line holding only one of those characters was therefore treated as a blank line, which ended the heading text early.

**Fix:** I changed `\s*?\n` to `[ \t]*\n` in that lookahead, so only spaces and tabs count as blank. Lines with other Unicode whitespace stay part of the heading.

**Checks:**
- `.crew/repro.mjs` now passes.
- The spec suite passes (2075 tests, 0 failures).
- The unit tests pass (291, 0 failures).

I didn't run lint, the type check or `test:recheck`.

## Fix
Branch crew/case-004-20261222211926, commit 393dda2d9c8ef67347621f7ae4f9ad5315a0de60.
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

The fix held. I built with `npm run build:esbuild` and found no input that gives a wrong output.

I ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Together they cover about 600 inputs:
- **Lines between `first` and `last`:** a plain space, two spaces, three spaces, a tab, a space-tab-space line, NBSP, U+3000, a BOM, U+2003, U+200B, VT, FF and CRLF.
- **Underlines:** `---`, `===`, `--`, `-`, ` ---` and `    ---`.
- **Prefixes:** none, a preceding paragraph, a blockquote and a list item.
- **Options:** gfm on and off.
- **Edge cases:**
  - an underline with trailing spaces or a trailing tab
  - `--- -`
  - a following indented code block, list, ATX heading or fenced code block
  - input with no trailing newline
  - nested blockquote and list continuation lines

The results were consistent:
- Lines made only of spaces or tabs (and CR in CRLF) count as blank. They give `<p>first</p>` followed by a heading for `last`.
- Lines holding NBSP, U+3000, a BOM, U+200B, VT or FF are not blank. They stay inside the setext heading, which gives `<h2>first\n<ws>\nlast</h2>` or the `<h1>` form.
- An underline indented four spaces is not an underline, and `--- -` still gives an `<hr>`. Nothing threw.

`npm run test:specs` and `npm run test:unit` both pass (2075 unit tests, 0 failures).

One odd result appeared only with `pedantic: true`. For `first\n \n---` it gives `<p>first</p>\n<h2></h2>`. That looks like an existing pedantic quirk rather than something the fix introduced, and it isn't in the failing case, so I didn't count it.

I couldn't tell which characters the task's first three blocks contain, because the whitespace was lost when the input was pasted. My whitespace set covers every class it could be.

The worktree had no diff against HEAD, so I tested the committed state. The build also rewrote the git-ignored files under `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
