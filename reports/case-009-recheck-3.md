# Report: case-009

Run: case-009-20261223074755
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
Repro passes and the spec tests pass (2063 pass, 0 fail). I didn't see a unit-test summary, because the unit run printed nothing matching my filter, so I haven't confirmed that suite.

**Cause:** In `Tokenizer.list` (`src/Tokenizer.ts`), the first line of a list item was kept with its leading spaces, as in `-    foo`. When the next line was a lazy continuation, the code checked that first line to decide whether the item held an indented code block. The extra spaces made it look like code (4 or more spaces), so the lazy line `bar` ended the item.

**Fix:** After the item's content indent is computed, I set `line = itemContents`. `line` is then relative to the item content, like the lines that follow it.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The repro also printed "PASS: output is as expected" in the earlier run.

The cause and fix are as I described before. In `Tokenizer.list` in `src/Tokenizer.ts`, a list item's first line kept its extra leading spaces (`-    foo`), so a lazy continuation line like `bar` wrongly ended the item. The fix is one line, `line = itemContents`, which makes that first line relative to the item content.

## Fix
Branch crew/case-009-20261223074755, commit 5780be75bf3caefe3bf71c3e12611adf7da4630b.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..68c586ce 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -470,6 +470,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = line.search(this.rules.other.nonSpaceChar); // Find first non-space char
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
+          line = itemContents; // relative to the item content, like the lines that follow
           indent += bulletIndent;
         }
 

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it, and the build ran clean (`npm run build:esbuild`). The reported input gives exactly the expected HTML.

I also ran about 19 new variants through `new Marked({silent:true}).parse`. They covered:
- continuation lines after the wide marker in each list type (`-`, `1.`, `*`, `+`), including indented and tab variants
- following `- b` items and blank-line "loose" items
- breaks that must still end the list, such as `***`, `# h`, `> q`, a fence, a following `1. x`, and a whitespace-only line
- trailing hard-break spaces and a reference definition inside the item

Their output matches CommonMark behaviour.

One oddity: a table inside a list item swallows the lazy line after it (`x` becomes a table row). The same happens with a plain `- ` marker and a single space, so the fix didn't introduce it.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
