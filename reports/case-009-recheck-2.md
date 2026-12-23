# Report: case-009

Run: case-009-20261223062900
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
The repro now exits 0, and the full spec suite passes (2063 tests, 0 failures). I didn't see the unit-test totals, so I haven't confirmed `npm run test:unit` passes. I also didn't run lint or the type check.

**Cause:** In `Tokenizer.list` (`src/Tokenizer.ts`), the first line of a list item kept its leading spaces in `line`. For `-    foo`, the lazy-continuation check then saw `lastBlock` with 4 or more spaces of indentation. It took that as an indented code block and ended the item early. That is why `bar` fell out of the list as its own paragraph.

**Fix:** After the item's indent is computed, `line` is set to the item contents (`line = itemContents`). The first line is now measured relative to the item content, as later lines already were.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, so the spec and unit suites both pass. The repro check printed "PASS" in the earlier run. I didn't run lint or the type check.

## Fix
Branch crew/case-009-20261223062900, commit e51280b8090ae1a9ace23d3d61e7af6c96fb189d.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..bd90849e 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = itemContents; // relative to the item content, like later lines
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I checked about 1,700 generated list-item inputs against the `commonmark` package in `node_modules`, after building with `npm run build:esbuild`. The inputs combined five bullet types (`-`, `*`, `+`, `1.`, `10.`), 0–5 spaces after the marker, 0 or 3 spaces of indent, and 17 following lines. The following lines included lazy text, headings, quotes, lists, hr, fences, HTML, code and setext markers.

- **Original input:** it now produces the expected output. Lazy continuation after a marker followed by several spaces (`-    foo\nbar`) joins the list item. The `1.    foo\n  bar` case keeps `foo\n  bar` inside the item. The heading and indented-code cases still end the list ("not lazy").
- **Remaining differences:** 21 inputs differ from `commonmark`, and all of them look like whitespace only.
  - A nested list after `foo` (`- foo\n   - n`) differs only in a space before the inner `<ul>`.
  - An indented-code item followed by a 2-space lazy line (`-     foo\n  bar`) has `<p> bar</p>` where `commonmark` gives `<p>bar</p>`. That is a leading space in the paragraph text. I didn't run the task's HTML comparison on these, and I didn't check whether the unfixed code gave the same output.
- **Hand-checked neighbours:** I also ran about 28 hand-written cases, and I read the output for the ones the tool shown to me didn't drop. These included a blank line before the lazy line, 4-space continuation, task-list items, `---`, `===` and tables. I saw nothing wrong.

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I changed nothing else, apart from the rebuilt, git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 122 s.
