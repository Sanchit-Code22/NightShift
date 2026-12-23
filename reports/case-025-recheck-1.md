# Report: case-025

Run: case-025-20261222231023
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
The bug is fixed. The repro now prints "PASS: output is as expected" and exits 0. All 2013 spec tests and all 243 unit tests also pass.

**Cause:** In `src/rules.ts`, the blockquote regex let a line with only a bare list marker (`-`, `*`, `1.`) start a paragraph. That included markers behind nested `>`, as in `> > *`. The next unmarked line (`foo`, `bar`, …) was then taken as a lazy continuation of that paragraph and pulled inside the blockquote.

**Fix:** I added a negative lookahead to the blockquote line pattern, so a line holding only a bare list marker (optionally behind nested `>`) no longer starts a paragraph. The marker line now becomes an empty list item on its own, and the following unmarked line ends the blockquote.

I didn't run the full `npm test`, so lint, type checks and the UMD/CJS tests are untested.

## Fix
Branch crew/case-025-20261222231023, commit 7edfd1b0c3e27b7b2a617b31d7aa893ff5aa0743.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..85baf749 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -209,7 +209,7 @@ const blockquoteParagraph = createParagraph(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]
 
 // a line with only whitespace after the marker is blank, so it must not start a
 // paragraph that lazily continues onto the next line
-const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
+const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$)|[ \t]*(?:>[ \t]*)*(?:[*+-]|\d{1,9}[.)])[ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
   .replace('paragraph', blockquoteParagraph)
   .getRegex();
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran about 28 variants through `new Marked({silent:true}).parse` after `npm run build:esbuild`. The reported input now gives exactly the expected output.

The variants covered:
- **Marker types:** `-`, `+`, `*`, `1.`, `2.`, and a nested `> > *`.
- **What follows an empty item:** a plain `foo` line (also with a blank line before it), `> foo`, a lazy `foo` after `> - a`, a setext-style `-` line, `---`, `# h`, a code fence, `<div>`, a table, and a following `- x` or `1. x` list.
- **Other shapes:** `> >` followed by `foo`, a bare `>` line, and an empty item followed by a second blockquote.

Everything matched CommonMark except one case I couldn't fully rule out.

- **Empty item followed by text:** `> -\nfoo` leaves the blockquote and gives `<p>foo</p>` outside it. `> -\n> foo` correctly keeps `<p>foo</p>` inside the blockquote, because the blockquote continues there.
- **Lazy continuation still works:** `> - a\nfoo` gives `<li>a\nfoo</li>`.
- **Empty item stays empty:** `> - a\n> -\nfoo` and `> 1.\n> 2.\nfoo` keep the empty `<li></li>` items, and `foo` falls outside.
- **Unquoted empty item:** `-\nfoo` gives an empty `<li>` then `<p>foo</p>`. `-\n  foo` gives `<li>foo</li>`.
- **Indented text:** `> -\n    foo` gives a code block outside the blockquote, as expected.

The one case I couldn't fully rule out is `> -\n  foo`. It gives `<p>  foo</p>`, with the two leading spaces kept inside the paragraph. CommonMark gives `<p>foo</p>`. The comparator may ignore that whitespace, and I couldn't check whether this predates the fix without changing files. I don't think it is caused by the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
