# Report: case-025

Run: case-025-20261223164658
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
The repro now passes and the existing spec and unit tests still do.

**Cause:** In `src/rules.ts`, the blockquote regex treated a `>` line holding only a bare list marker (`-`, `*`, `1.`) as the start of a paragraph. The following unprefixed line was then lazily continued into that blockquote. An empty list item can't start a paragraph, so this was wrong.

**Fix:** I added a negative lookahead to the blockquote rule. A bare list marker, including one behind nested `>` markers, no longer opens a lazy paragraph. The `foo`, `bar`, `baz` and `qux` lines now end the blockquote as separate paragraphs.

**Checks:** `node .crew/repro.mjs` exits 0. `npm run test:specs` printed nothing I could read, so I'm not counting it as passed. The unit tests report 2013 pass and 0 fail.

I didn't run lint, the type check or `test:recheck`. The new lookahead has an optional repeated group, `(?:>[ \t]*)*`, so a `recheck` pass is worth running for ReDoS.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0, so the build, spec tests and unit tests all pass. The repro also exited 0 earlier.

I still haven't run lint, the type check or `test:recheck`. The new lookahead has an optional repeated group, `(?:>[ \t]*)*`, so a `recheck` pass is still worth doing for ReDoS.

## Fix
Branch crew/case-025-20261223164658, commit 11a2d62ff7d66a4faeef311818e4b35ae761ce1c.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..ab1a4ff9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -209,7 +209,7 @@ const blockquoteParagraph = createParagraph(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]
 
 // a line with only whitespace after the marker is blank, so it must not start a
 // paragraph that lazily continues onto the next line
-const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
+const blockquote = edit(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(?![ \t]*(?:>[ \t]*)*(?:[*+-]|\d{1,9}[.)])[ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/)
   .replace('paragraph', blockquoteParagraph)
   .getRegex();
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran 28 inputs through `new Marked({silent:true}).parse` after `npm run build:esbuild`, and every output matches what CommonMark would give.

- **Reported input:** it now produces exactly the expected HTML. A line like `foo` after an empty `> -` item is a separate paragraph outside the blockquote. `qux` is outside the blockquote and `quux` starts a new one.
- **Same shape with other markers:** `+`, `1.`, `2.` (gives `start="2"`), nested `> > -`, and `> 1.\n> 2.\nfoo` all behave correctly.
- **Inputs that used to work:**
  - Lazy continuation after a non-empty item (`> - a\nfoo`) still joins the item's paragraph.
  - Indented content after an empty item (`> -\n>   foo`) still goes inside the item.
  - `> -\n> - b` still gives two items.
  - `> - a\n>   -\nfoo` still gives an `<h2>` setext heading.
- **Block starts after an empty item:** a heading, `---`, a fence, indented code, an HTML block and `1. x` each end the blockquote and render as their own block.
- **Blank-line variants:** `> -\n\nfoo` and `> -\n> \n> foo` both render correctly.

The build rewrote the ignored `lib/` bundles. The probe script is `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
