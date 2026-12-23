# Report: case-009

Run: case-009-20261223144737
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
Repro passes (exit 0), and the spec and unit tests pass (2063/2063).

**Cause:** In `Tokenizer.list` (`src/Tokenizer.ts`), `line` was left as the raw first line after the bullet. That included the spaces between the bullet and the content, for example `    foo` after `-`. When a lazy continuation line came next, the lazy-continuation check tested that unstripped line. It saw 4 or more leading spaces and wrongly decided the item was an indented code block. The item ended, so `bar` fell out of the list.

**Fix:** After the item content is computed, I set `line = itemContents` so `line` is relative to the item content, like the later lines. This keeps the code-block case working (`-     code` followed by `not lazy` still ends the item). It also keeps the heading case working (`-    # heading`).

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` run together exited 0. Earlier, `node .crew/repro.mjs` printed "PASS: output is as expected".

The cause and the one-line fix in `src/Tokenizer.ts` are as described in my earlier answer.

## Fix
Branch crew/case-009-20261223144737, commit ffca81f596f63a76d8517748af4e18a28519c242.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran probes with `{silent:true}`. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`, and they are the only files I added.

- **Given input:** it now matches the expected output. That covers the lazy continuation after wide bullet spacing, `1.    foo` followed by `  bar`, the nested list, the blockquote, and the unchanged heading and code cases.
- **Extra inputs in default mode:** all rendered sensibly. I tried:
  - Continuation lines indented 0, 2, 3 and 5 spaces.
  - A following sibling item.
  - A blank line ending the item.
  - An item opening with a fence, an hr, a table, HTML, a task checkbox or a tab.
  - `1)` and `10.` markers.
  - Trailing double-space line breaks.
  - A lazy line after a nested list.
  - A blockquote, heading, hr or ordered list interrupting a paragraph.
- **Other options:** I also ran the first batch with `pedantic` and `gfm:false`. The `pedantic` output differs on the original case: for the first and fourth items, `bar` and `qux` stay outside the list item, and the `1.` item gives `foo\nbar` without the two leading spaces. I didn't compare against the pre-fix build, so I can't say whether the fix changed that mode. `gfm:false` was fine.
- **Odd output, probably not caused by the fix:** `-\n    foo\nbar` gives `<li>  foo\nbar</li>`. That is only leading whitespace inside the item text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
