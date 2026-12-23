# Report: case-025

Run: case-025-20261223104141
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
expected: "<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>foo</p>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n</blockquote>\n<p>bar</p>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n</blockquote>\n<p>baz</p>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>qux</p>\n<blockquote>\n<p>quux</p>\n</blockquote>\n"
actual:   "<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>foo</p>\n</blockquote>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n<p>bar</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>baz</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>qux\nquux</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 533f4f734c; older ones cannot be built).

## Cause
The bug is fixed: `.crew/repro.mjs` now passes, and the spec suite passes (2013 tests, 0 failures). I did not run the unit tests separately. The shell reported a sandbox refusal on a LaunchServices lookup, which looks unrelated to the test results.

**Cause:** The `blockquote` rule in `src/rules.ts` treats a line like `> -` as the start of a paragraph. That paragraph then lazily continues onto the following unprefixed line (`foo`, `bar`, `baz`, `qux`). So those lines were pulled into the blockquote. A line that is only a bare list marker should start an empty list item, not a paragraph. A list item is not a paragraph, so lazy continuation must not apply.

**Fix:** I added a lookahead to the blockquote regex so a line that is only a bare list marker (`-`, `*`, `+`, `1.`, `1)`) does not start a lazy-continuation paragraph. Such a line is consumed on its own and the blockquote ends there. Lazy continuation after real paragraph text and after non-empty list items is unchanged.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites pass. Earlier, `.crew/repro.mjs` printed "PASS" and exited 0 with the same change.

## Fix
Branch crew/case-025-20261223104141, commit 8c16f3ab0fd9667c7ebbb74117722b286468c2e5.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..4e622cc6 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -209,7 +209,7 @@ const blockquoteParagraph = createParagraph(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]
 
 // a line with only whitespace after the marker is blank, so it must not start a
 // paragraph that lazily continues onto the next line
-const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
+const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(?! {0,3}(?:[*+-]|\d{1,9}[.)])[ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
   .replace('paragraph', blockquoteParagraph)
   .getRegex();
 

```

## Second opinion
Verdict: BROKEN

The fix mostly holds, but I found two inputs that give wrong output.

I rebuilt with `npm run build:esbuild`. The exact input from the task now gives the expected output. Related inputs also look right. These include `> 2.`, `> 1)`, `> -   `, a doubled `> > -` followed by `foo` or `> foo`, `> -` followed by `---` or `# h`, and `> -\n>\n> foo`. They also include `> -\n> bar\nbaz` (lazy continuation, correct), `> -\n    foo` (code block, correct) and the non-blockquote `-\nfoo` and `- \nfoo`.

Inputs with wrong output:
1. `> - -\nfoo` gives `<blockquote><ul><li><ul><li></li></ul></li></ul><p>foo</p></blockquote>`. CommonMark puts `foo` outside the blockquote, as in the task's case. The fix doesn't cover an empty list item nested inside another list item.
2. `> -\n  foo` gives `<blockquote><ul><li></li></ul></blockquote><p>  foo</p>`. The paragraph keeps its two leading spaces, where CommonMark gives `<p>foo</p>`. This may not come from the fix, and I didn't check the unfixed build.

Scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I changed nothing else, apart from the rebuilt `lib/` files, which are git-ignored.

VERDICT: BROKEN — `> - -\nfoo` and `> -\n  foo`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
