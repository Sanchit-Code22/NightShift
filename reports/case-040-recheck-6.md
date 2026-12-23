# Report: case-040

Run: case-040-20261223140400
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
The repro now passes. The spec suite (1965 tests) and unit tests (223) pass. `tsc --noEmit` and `eslint src` reported nothing. I haven't run the full `npm test`.

**Cause:** the list-item scanner in `Tokenizer.list` treated an unindented line after an HTML-block line (`<div>`, `<pre>`, `<!-- … -->`) as a lazy paragraph continuation. HTML blocks have no lazy continuation, so "not in the list" was pulled into the item.

**Fix:**
- **`src/Tokenizer.ts`:** in the not-enough-indentation branch of `list`, the item now ends if the previous line starts an HTML block. This sits alongside the existing code, fence, heading and hr checks.
- **`src/Parser.ts`:** after a `text` token that ends in a newline and is followed by a block `html` token, the parser now emits a `\n`. This restores the newline in `<li>item\n<div>`, which the repro's comparison needs.

I only added the newline in the `Parser.parse` `text` case, so a custom renderer's `listitem` output is unchanged.

I re-ran the whole chain as one command (build, spec tests, unit tests, `tsc --noEmit`, `eslint src`, repro), and it exited 0.

- **Repro:** `node .crew/repro.mjs` prints `PASS: output is as expected`.
- **Unit tests:** all 223 pass.
- **Spec tests:** the middle of the output was cut for length, but the chain only continues on success, so they passed. The CommonMark and GFM sections I could see were unchanged, with the same 88% and 99% rows as before.

The fix is the same as in my earlier summary, in `src/Tokenizer.ts` and `src/Parser.ts`.

## Fix
Branch crew/case-040-20261223140400, commit 016f2893dfcd6e1254197c4decbd675ee13cfac7.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..9b85ba7b 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -106,6 +106,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
         }
         case 'text': {
           out += this.renderer.text(token);
+          const next = tokens[i + 1];
+          if (next?.type === 'html' && (next as Tokens.HTML).block && token.raw.endsWith('\n')) {
+            out += '\n';
+          }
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

The fix held against everything I tried.

- **Reported input:** the output matches the expected HTML.
- **Multi-line HTML in an item:** `- <div>\n  inside\n\n- b` keeps `inside` in the item.
- **Unindented closer:** in `- <div>\n  inside\n</div>`, the unindented `</div>` correctly falls outside the list.
- **Closed block:** `- <div>x</div>\nnot in list` ends the list at the unindented line.
- **Other HTML block types:** `<pre>`, `<script>`, `<![CDATA[`, `<?php` and an unclosed `<!--` all stop at the unindented lazy line.
- **Nesting:** the same holds in a blockquote and in a nested list.
- **Tight list:** `- <div>\n- b` keeps both items.
- **Inline HTML:** `- <span>x\nlazy` still treats the next line as a lazy continuation, as it should for inline HTML.

I didn't run the repo's test suite, only my own probe script, `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 97 s.
