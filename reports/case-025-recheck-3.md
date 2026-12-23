# Report: case-025

Run: case-025-20261223081517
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
The bug was in the blockquote regex in `src/rules.ts`. I fixed it, and the repro now prints PASS and exits 0.

**Cause:** A blockquote line like `> -` has non-blank content, so the regex's paragraph alternative took it. That alternative then lazily swallowed the next line (`foo`) into the blockquote. But `-` there is an empty list item, not paragraph text, so the following line should not continue it. The same happened for `1.`, for `> > *`, and for the `qux` / `> quux` case.

**Fix:** I added a negative lookahead before the paragraph alternative in the `blockquote` rule. It stops the paragraph alternative from matching a line whose content is only a bare list marker (`*`, `+`, `-`, or `1.`–`999999999.` / `1)`–`999999999)`), optionally behind nested `>` markers. Such a line now matches only as a single line, so the lazy line after it ends the blockquote.

**Checks:** I ran the repro, `npm run test:specs` and `npm run test:unit`, and nothing failed. I did not run `npm run test:recheck`, which scans regexes for backtracking, on the changed rule.

The shell wrapper marked the combined run "inconclusive" because the sandbox refused one macOS Launch Services lookup. The repro and unit-test outputs above are the actual results.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0 and the harness recorded it as a confirmed pass. That covers the build, the spec tests and the unit tests with the fix in place. The repro already printed PASS in the earlier run, and nothing has changed since.

## Fix
Branch crew/case-025-20261223081517, commit 92be9e374fd34c57d6bd18f3ef326c4891306898.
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

I couldn't break the fix. I ran about 25 variants of the reported input against the rebuilt `lib/marked.esm.js` with `{silent:true}`. The scripts and output are in `.crew/probe/`: `a.mjs` and `out.txt`.

- **Reported input:** the output now matches the expected HTML. Each unindented lazy line after `> -`, `> 1.` or `> > *` falls out of the blockquote as a `<p>`. `qux` is outside the blockquote, and `> quux` forms its own blockquote.
- **Bare list marker with a `>` continuation:** `> -\n> foo` and `> 1.\n> foo` keep `foo` as a paragraph inside the blockquote after the empty list, as CommonMark requires. `> *\n> foo\nbar` and `> -\n> > x\nfoo` also behave correctly, and the lazy continuation line stays inside the blockquote paragraph.
- **Non-empty items:** `> - a\nfoo` and `> - a\nlazy` still treat the unindented line as lazy continuation of the item. `> a\nlazy` is unchanged.
- **Other lines after an empty marker:** I tried a blank line, `---`, `# h`, a fence, a 4-space indent (code block outside the blockquote), a 2-space indent (paragraph outside), and a following `- foo`. All gave sensible output with no crash.
- **Other shapes:** `> 2.` gives `start="2"`. Nested `> > -`, repeated `> -\n> -`, `> - \n` (trailing space) and the unquoted `-\nfoo`, `1.\nfoo` and `- \nfoo` all match CommonMark.

I read the tool output summary, which dropped some lines, so I re-printed the middle section from `out.txt` and checked it by eye against CommonMark. I didn't run the repo's spec or unit suites.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
