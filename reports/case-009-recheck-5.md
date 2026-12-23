# Report: case-009

Run: case-009-20261223101321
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
Fixed. `.crew/repro.mjs` now passes, and the spec tests (2063) and unit tests (290) pass with 0 failures.

**Cause:** In `list()` in `src/Tokenizer.ts`, the lazy-continuation check used the first line of a list item including the whitespace after the bullet. With `-    foo`, that line had 4 leading spaces and was treated as an indented code block, so the following lazy line (`bar`) ended the item.

**Fix:** For non-pedantic lists, the item's first line (`line`) is now set to the item content, with the indentation after the bullet removed. The check therefore applies only to genuine indented code (more than 4 spaces after the bullet). The `-     code` case still ends the item as before.

I didn't run lint, type checks or the other `npm test` steps.

The list-item bug is fixed in `src/Tokenizer.ts`, and the check you asked for now passes. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. My earlier piped runs showed the same results: 2063 spec tests passed, 290 unit tests passed, and none failed. I didn't run lint or the type check.

## Fix
Branch crew/case-009-20261223101321, commit b5748691129c83251c8530902b4feb1be0c54fc7.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..04507043 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = itemContents; // later checks are relative to the item content
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. All six cases in the report now give the expected output. I probed about 38 variants in two scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`, and found no output that breaks CommonMark behavior. I didn't run the repo's test suite.

- **Lazy continuation after a wide marker:** `-    foo` followed by `bar` joins the item for `-`, `1.`, `10.`, `1)`, `*` and `+`. It also works with CRLF line endings, and inside blockquotes with or without the `>` on the continuation line.
- **Interrupting blocks:** `---`, `***`, `# h`, `> q`, a fenced code block, `<div>`, and a following `1.` list still end the item and start a new block. A blank line followed by `bar` is a separate paragraph.
- **Other list content:** a following `- b` item with a lazy line works. Indented content, a nested list at 5 spaces, loose items with a 5-space continuation paragraph, and task-list items all render correctly.
- **Narrower and wider markers:** `-   foo` and `-      foo` (code) behave as before. The code and heading cases still end the item.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 103 s.
