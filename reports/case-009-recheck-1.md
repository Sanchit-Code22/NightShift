# Report: case-009

Run: case-009-20261222224706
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
expected: "<ul>\n<li>foo\nbar</li>\n</ul>\n<p>paragraph</p>\n<ol>\n<li>foo\n  bar</li>\n</ol>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested\nbaz</li>\n</ul>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote\nqux</p>\n</blockquote>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
actual:   "<ul>\n<li>foo</li>\n</ul>\n<p>bar</p>\n<p>paragraph</p>\n<ol>\n<li>foo</li>\n</ol>\n<p>  bar</p>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>\n<p>baz</p>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote</p>\n</blockquote>\n</li>\n</ul>\n<p>qux</p>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4969cf28e5; older ones cannot be built).

## Cause
**Cause:** In `Tokenizer.list` (`src/Tokenizer.ts`), `line` held the item's first line with its leading spaces still attached. For `-    foo`, that was `"    foo"`, with four spaces. A lazy continuation line like `bar` is checked against `line`, and the four spaces made it look like an indented code block. The list item therefore ended early and `bar` became a separate paragraph.

**Fix:** In the non-pedantic, non-blank branch, I set `line = itemContents` right after `itemContents` is computed. `line` is now relative to the item content, so the lazy-line checks see `foo` instead of `    foo`.

**Checks:**
- `.crew/repro.mjs` now passes.
- The spec suite passes, with 2063 tests and 0 failures.
- The unit tests pass, with 290 tests and 0 failures.

I didn't run lint, the type tests or the recheck script.

## Fix
Branch crew/case-009-20261222224706, commit 9d08c81c22548f4c22c30c62873831982fa2b64c.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..6f3a5484 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          // make `line` relative to the item content so its leading spaces are not mistaken for indented code
+          line = itemContents;
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: BROKEN

The fix mostly holds, but I found one input it gets wrong.

The `build:esbuild` build passed, and `test:specs` exited 0. The `src/` tree had no uncommitted diff, so I couldn't compare against the pre-fix build. All 32 probe inputs are in `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

**Passing:** all five lazy-continuation cases from the report now give the expected output. So do these variants:
- Ordered lists (`1.`) and `*`/`+` markers.
- Nested lists and nested blockquotes.
- Hard breaks (`foo  \nbar`).
- A block starter after the item (`>`, `#`, `***`, a code fence, `1.`, `<div>`), which correctly ends the list.
- A blank line before the next paragraph, which correctly ends the list.
- Tables and link definitions inside the item.
- `-     code` (5 spaces), which gives a code block with the next line not lazy.

**Failing:** a lazy line followed by a setext underline.

- Input: `"-    foo\nbar\n===\n"`
- Got: `<ul><li><h1>foo\nbar</h1></li></ul>`
- Expected (CommonMark): the item stays a paragraph, `<li>foo\nbar\n===</li>`, because a lazy line can't become a setext heading.
- Comparison: the same text with a normal one-space marker gives `<li>foo\nbar\n===</li>`, as does `- foo\n  bar\n===`. Only the multi-space marker case misbehaves.

VERDICT: BROKEN — `"-    foo\nbar\n===\n"` (and likely the same pattern with `---` as the underline, which I didn't probe)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
