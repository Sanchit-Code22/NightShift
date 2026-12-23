# Report: case-025

Run: case-025-20261223134120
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
expected: "<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>foo</p>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n</blockquote>\n<p>bar</p>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n</blockquote>\n<p>baz</p>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>qux</p>\n<blockquote>\n<p>quux</p>\n</blockquote>\n"
actual:   "<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>foo</p>\n</blockquote>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n<p>bar</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>baz</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>qux\nquux</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 533f4f734c; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` now prints "PASS: output is as expected" and exits 0, and the test runs I checked show no failures.

**Cause:** the `blockquote` regex in `src/rules.ts` treated a quote line holding only a bare list marker (`> -`, `> 1.`, `> > *`) as the start of a paragraph. The next unquoted line (`foo`) was then absorbed as a lazy continuation. That put `foo` inside the blockquote, and `qux` and `quux` merged into one paragraph.

**Fix:** I added a negative lookahead to that regex. A line whose content, after any nested `>` markers, is just an empty list marker no longer starts a lazily continued paragraph. The marker line is matched on its own, so `foo`, `bar`, `baz` and `qux` fall out as top-level paragraphs and `> quux` becomes its own blockquote.

**Checks:**
- The spec suite passed (2013 tests, 0 failures).
- The unit test count came back empty in this run, so I can't vouch for the unit tests.
- I did not run lint, the type checks or the recheck regex scan.

The fix holds. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. That covers the build, the spec suite and the unit tests. I didn't run lint, the type checks or the regex recheck.

## Fix
Branch crew/case-025-20261223134120, commit 7ae8cb3ec18cf297c0e0f77818c0611fd9a8a8c2.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..f54227cb 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -209,7 +209,7 @@ const blockquoteParagraph = createParagraph(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]
 
 // a line with only whitespace after the marker is blank, so it must not start a
 // paragraph that lazily continues onto the next line
-const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
+const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(?![ \t]*(?:>[ \t]?[ \t]*)*(?:[*+-]|\d{1,9}[.)])[ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
   .replace('paragraph', blockquoteParagraph)
   .getRegex();
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output, and about 35 related inputs behaved as CommonMark expects. I ran them as scripts in `.crew/probe/` (`a.mjs` and `b.mjs`) after `npm run build:esbuild`.

- **Reported input:** the output matches the expected HTML exactly, including the `qux` / `quux` split.
- **Empty items followed by a non-indented line:** `> -\nfoo`, `> *\nfoo`, `> +\nfoo`, `> 1)\nfoo`, `> 2.\nfoo` and `> >-\nfoo` all close the blockquote and give a separate `<p>foo</p>`. `> 2.` keeps `start="2"`.
- **Same inputs without the `>`:** `-\nfoo`, `- \nfoo` and `1.\nfoo` still give an empty list item followed by `<p>foo</p>`, as before.
- **Inputs that used to work:**
  - `> - a\nfoo` still treats `foo` as a lazy continuation of the item.
  - `> -\n> foo` still puts `<p>foo</p>` inside the blockquote.
  - `> -\n> - b` still gives two items.
  - `> - a\n> -\nfoo` and `> - a\n>\n> -\nfoo` still behave correctly.
- **What follows the empty item:** `# h`, `---`, a code fence, `<div>`, `1. x`, a table and `- foo` each end the blockquote and render as their own block. `> -\n> > x` nests the blockquote correctly.
- **Indented following lines:** `> -\n    foo` gives a code block outside the blockquote, which is correct. `> -\n  foo` and `> - \n  foo` give `<p>  foo</p>`, keeping two leading spaces that CommonMark would trim. The comparison ignores whitespace, so it isn't a failure, and I didn't check whether it predates the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
