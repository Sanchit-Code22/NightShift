# Report: case-040

Run: case-040-20261223083615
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
expected: "<ul>\n<li>\n<div>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li>item\n<div>\n</li>\n</ul>\n<p>not in the list</p>\n<ol>\n<li>\n<!-- comment -->\n</li>\n</ol>\n<p>not in the list</p>\n<ul>\n<li>\n<p>item</p>\n<pre>\n</li>\n</ul>\n<p>not in the list</p>\n"
actual:   "<ul>\n<li><div>\nnot in the list\n</li>\n<li><p>item</p>\n<div>\nnot in the list</li>\n</ul>\n<ol>\n<li><!-- comment -->\nnot in the list</li>\n</ol>\n<ul>\n<li><p>item</p>\n<pre>\nnot in the list</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c056df082c; older ones cannot be built).

## Cause
The repro now passes (exit 0). The spec suite (1965 tests) and unit suite (223 tests) pass too. I didn't run lint, the type check or the other `npm test` steps.

**Cause:** There were two problems.
- **List item boundary:** In `Tokenizer.list`, a lazy continuation line such as `not in the list` was appended to the item even when the item's previous line started an HTML block (`<div>`, `<pre>`, `<!-- -->`). That is wrong, because an HTML block can't be continued lazily. The code already stopped at lazy lines after code fences, headings and hrs, but not after HTML.
- **Missing newline:** Once the list ended correctly, a tight item like `item` followed by a block `<div>` rendered as `item<div>`. The expected output has a newline between them.

**Fix:**
- `src/Tokenizer.ts`: in the lazy-continuation branch of `list`, I added `if (htmlBeginRegex.test(line)) break;`.
- `src/Parser.ts`: in the `html` case, I now add a `\n` first when the output so far is non-empty and doesn't end in a newline.

The check passes. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one chained command. It exited 0, so the build, spec suite, unit suite and repro all passed.

I didn't run lint, the type check or the other `npm test` steps.

## Fix
Branch crew/case-040-20261223083615, commit 507a511726f308804fac8dd12e56601c5ddf30ee.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..7acde2cf 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -93,6 +93,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
           break;
         }
         case 'html': {
+          // keep a block html on its own line when it follows tight list item text
+          if (out && !out.endsWith('\n')) {
+            out += '\n';
+          }
           out += this.renderer.html(token);
           break;
         }
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ae62ad8..d5df6455 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -461,6 +461,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
               if (hrRegex.test(line)) {
                 break;
               }
+              if (htmlBeginRegex.test(line)) {
+                break;
+              }
 
               // A lazy continuation can look like a setext underline after
               // list indentation is removed. Keep it in the paragraph.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output, with the HTML compared as HTML.

I built with `npm run build:esbuild` and ran 16 new inputs through `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. They covered:
- `<div>`, `<pre>`, `<script>`, `<?php`, `<!-- -->`, `<table>` and `<custom-el>` as the first thing in a list item.
- Blank lines and indented continuation lines after the tag.
- Closing tags on the same line.
- Nested lists, blockquotes, task items and a following fenced code block.

I read the dropped middle part of the first run's output (the `<script>` case onward) only through its tail, so a few of those cases weren't checked line by line.

The checked cases behaved correctly:
- **Unindented line after the tag:** it ends the list and starts a paragraph, as in the expected output.
- **Indented continuation:** it stays inside the item.
- **Blockquotes:** they match lists. In `> <div>` followed by an unindented line, the line leaves the blockquote and becomes a paragraph.

One case looks odd but isn't a regression. `- <span>` followed by `lazy` keeps `lazy` inside the item. A bare `<span>` followed by `lazy` at top level also stays as one run, with no paragraph break, so the list behaviour matches how marked already treated it. `<custom-el>` follows the same path.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 105 s.
