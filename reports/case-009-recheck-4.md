# Report: case-009

Run: case-009-20261223090252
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
expected: "<ul>\n<li>foo\nbar</li>\n</ul>\n<p>paragraph</p>\n<ol>\n<li>foo\n  bar</li>\n</ol>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested\nbaz</li>\n</ul>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote\nqux</p>\n</blockquote>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
actual:   "<ul>\n<li>foo</li>\n</ul>\n<p>bar</p>\n<p>paragraph</p>\n<ol>\n<li>foo</li>\n</ol>\n<p>  bar</p>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>\n<p>baz</p>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote</p>\n</blockquote>\n</li>\n</ul>\n<p>qux</p>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4969cf28e5; older ones cannot be built).

## Cause
Repro passes, and the unit tests pass (2063 of 2063). I didn't see the spec-test summary; the tail of that output was cut.

**Cause:** In `Tokenizer.list`, the `line` variable holds the item's first line. For `-    foo`, it still had its leading spaces, 4 in this case. A lazy continuation line such as `bar` runs the "indented code block" check against that line. It saw 4 or more spaces and ended the list item, even though the real content was just `foo`. The same happened for `1.    foo`, `*    - nested` and `+    > quote`.

**Fix:** In `src/Tokenizer.ts`, once the item's content indent is known, I changed `line` to start at the content (`line = line.slice(indent)`). The lazy-continuation checks now look at the content rather than the padding. A genuine code block, as in `-     code`, still keeps its 4 spaces, so `not lazy` stays out of the item.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. The repro test passed earlier, and the cause and fix are as described in my previous message.

## Fix
Branch crew/case-009-20261223090252, commit 71e0185639560590efb61d1cadb2d6b50a76a56a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..a43397b4 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = line.slice(indent);
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

The fix held against everything I tried. I ran about 30 new inputs with `{silent:true}`, `gfm:false` and `pedantic`, and none gave a wrong result. I did not diff the `gfm:false` and `pedantic` outputs against references.

- **Original case:** the given input gives exactly the expected output.
- **Paired comparisons:** I compared the wide-indent forms with their single-space equivalents. These came out identical: `1.    foo` with `2.    baz` items, trailing-space hard breaks, a following `- baz`, `<div>` and table-like lines.
- **Two differences, both consistent with CommonMark:**
  - `-    foo\nbar\n    - sub`: the `- sub` line is indented 4 but the item's content column is 5. It is therefore lazy paragraph text, not a nested list.
  - `-    foo\n\tbar`: a tab reaches only column 4, so it is also lazy continuation. The output is `foo\nbar`.
- **Possible bug I did not confirm:** `1.    foo\nbar\n2.    baz\nqux` gives `<ol><li>foo</li></ol><p>bar\n2.    baz\nqux</p>`. The ordered list ends at `2.    baz`. The `1. foo\nbar\n2. baz\nqux` form gives the same result, so this predates the fix and is not a regression from it. It is probably marked's rule about when a new ordered item can interrupt a paragraph, but I did not check it against the spec.

Scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
