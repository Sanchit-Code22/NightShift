# Report: case-040

Run: case-040-20261222190249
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
The fix is in and the repro now passes. `npm run test:types` still fails, but it fails the same way with my changes stashed, so my changes aren't the cause.

**Cause:** Two things went wrong in how list items ended.
1. In `Tokenizer.list`, lazy continuation let a non-indented line join a list item even when the item's last line opened an HTML block (`<div>`, `<pre>`, `<!--`). An HTML block can't be continued lazily, so the line should end the list.
2. Once the list ended correctly, a tight item rendered as `item<div>`, because the text token had no newline before the HTML block.

**Fix:**
- `src/Tokenizer.ts`: the lazy-continuation branch now breaks when the previous line matches `htmlBeginRegex(3)`.
- `src/Parser.ts`: after rendering a `text` token, if the next token is a block-level `html` token, it appends `\n`.

**Checks:**
- `node .crew/repro.mjs` passes (exit 0).
- The spec suite (1965 tests), the unit tests (223) and `npx eslint src` all pass.
- `npm run test:types` fails with errors in `test/types/walk-tokens.ts`. It starts with TS7016, "Could not find a declaration file for module 'marked'", and then TS7006 on two parameters. The output was the same with and without my changes. The `marked` types don't resolve in this environment, and I left that alone because it's outside the task.

I didn't touch `lib/`; `npm run build:esbuild` regenerates it.

## Fix
Branch crew/case-040-20261222190249, commit 696cce976fdb6b288d6dd1199c98645ebe7786f8.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..5607f7b2 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -106,6 +106,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
         }
         case 'text': {
           out += this.renderer.text(token);
+          // keep a line break between tight text and a following html block
+          if (tokens[i + 1]?.type === 'html' && (tokens[i + 1] as Tokens.HTML).block) {
+            out += '\n';
+          }
           break;
         }
 
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ae62ad8..28b25d86 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -461,6 +461,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
               if (hrRegex.test(line)) {
                 break;
               }
+              // an html block cannot be continued lazily
+              if (this.rules.other.htmlBeginRegex(3).test(line)) {
+                break;
+              }
 
               // A lazy continuation can look like a setext underline after
               // list indentation is removed. Keep it in the paragraph.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it and ran 14 inputs through `new Marked({silent:true}).parse()`. The script is `.crew/probe/a.mjs`.

- **Reported input:** the HTML matches the expected output. The only differences are whitespace and `<li>` newlines, which the comparison ignores.
- **Cases that still work:**
  - HTML block with indented continuation (`- <div>\n  inside`).
  - HTML block followed by a blank line, then an indented paragraph.
  - HTML block followed by a sibling item.
  - `<script>` block that ends at a blank line.
  - Unindented `</div>` after the item, which closes the list.
  - A multi-line comment starting in the item, whose lazy line becomes a paragraph.
  - A task-list item.
  - A nested `<div>` in the item.
  - `<?php` in an ordered list.
  - A list inside a blockquote.
  - An inline `<span>` in an item, where lazy continuation still applies.
  - A paragraph interrupted by `<div>` in an item (`- a\n  <div>`), which stays in the item.
  - A paragraph interrupted by an unindented `<div>` (`- a\n<div>`), which ends the list.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
