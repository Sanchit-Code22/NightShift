# Report: case-040

Run: case-040-20261222232932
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
The repro now passes, and the spec tests (1965) and unit tests (223) all pass. I did not run lint or the type check.

**Cause:** There were two problems.
- In `src/Tokenizer.ts`, a non-indented line after a list item whose last line was a block HTML start (`<div>`, `<pre>`, `<!--`) was treated as a lazy paragraph continuation. HTML blocks have no lazy continuation, so that line should end the list.
- In `src/Parser.ts`, a block HTML token that followed tight list item text, as in `- item\n  <div>`, was rendered on the same line as the text. The expected output needs the newline between them.

**Fix:**
- **`src/Tokenizer.ts`:** the lazy-continuation check now breaks when the previous line matches `htmlBeginRegex`. It sits next to the existing fence, heading and hr checks.
- **`src/Parser.ts`:** a block `html` token now gets a leading `\n` when the output so far is non-empty and doesn't already end in a newline.

The bug is fixed. The repro passes, and `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 as a single command. I did not run lint or the type check.

The fix is the same as in my earlier answer, in two files:
- **`src/Tokenizer.ts`:** a non-indented line after a list item whose last line starts an HTML block now ends the list instead of continuing it.
- **`src/Parser.ts`:** a block HTML token that follows tight list item text now starts on a new line.

## Fix
Branch crew/case-040-20261222232932, commit 8a69ce27ae19728a4e958a0ac0b4bde8f093fbdc.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..74b9883c 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -93,6 +93,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
           break;
         }
         case 'html': {
+          // a block html token directly after tight list item text needs its own line
+          if (token.block && out && !out.endsWith('\n')) {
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

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran the original input plus 15 new cases through `new Marked({silent:true}).parse`, using the script `.crew/probe/a.mjs`.

- **Original input:** matches the expected output. The `<div>`, `<!-- comment -->` and `<pre>` list items each stop before the unindented "not in the list" line, which becomes its own paragraph.
- **Variants that behave correctly:**
  - HTML start lines in other positions: `<script>`, `<p>` and `<?php` at the start of an item, `1)` as the ordered-list marker, and an HTML start inside a blockquote or a nested list.
  - Blocks that continue past the start line: an indented continuation line, a blank line then more indented text, and a multi-line comment.
  - Inputs that used to work: `<div>x</div>` followed by an unindented line, an inline `<span>` item with lazy continuation, `- a` followed by an unindented `<div>`, and a task item `- [ ] <div>`.
- **Two cases worth noting that still look right:** `- <pre>`, a blank line, then `bar` and `</pre>` ends the list and renders `foo` and `bar</pre>` as paragraphs. A multi-line comment's unindented continuation lines also fall out of the list as a paragraph. Both are consistent with CommonMark.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 80 s.
