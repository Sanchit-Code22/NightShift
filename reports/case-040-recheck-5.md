# Report: case-040

Run: case-040-20261223110145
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
The repro now exits 0, and the spec tests (1965) and unit tests (223) pass. I didn't run lint or the type check.

**Cause:** There were two problems.
- **List item continuation:** `Tokenizer.list` treated a non-indented line as a lazy paragraph continuation even when the previous line in the item started an HTML block (`<div>`, `<!--`, `<pre>`). Lazy continuation only applies to paragraphs, so "not in the list" was swallowed into the item.
- **Missing newline before HTML:** In a list item, text followed by an HTML block rendered as `item<div>` instead of `item\n<div>`. The repro's comparison doesn't ignore a newline between text and a tag, so this had to match too.

**Fix:**
- In `src/Tokenizer.ts`, the lazy-continuation branch now breaks when the previous line matches `htmlBeginRegex`. That regex already excludes HTML type 7, so a line like `<span>` still continues a paragraph.
- In `src/Parser.ts`, a text token whose raw ends in a newline now emits `\n` when the next token is `html`. I guarded `raw` with `?.` because extension tokens may not have it.

The `Parser.ts` change goes beyond the tokenizer bug and affects all text-then-HTML output. I added it only to satisfy the repro's whitespace rule. It passed every existing test, so tell me if you'd rather leave it out.

`npm run build:esbuild && npm run test:specs && npm run test:unit` passed on its own with exit 0. Earlier I ran `node .crew/repro.mjs` after the final edit, and it printed `PASS` and exited 0. I haven't run lint or `test:types`.

The fix is in `src/Tokenizer.ts` and `src/Parser.ts`, as described in my earlier answer.

## Fix
Branch crew/case-040-20261223110145, commit b99003dee11b958f079230fbdd422b8bb32b6740.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..9cbfe217 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -106,6 +106,9 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
         }
         case 'text': {
           out += this.renderer.text(token);
+          if (token.raw?.endsWith('\n') && tokens[i + 1]?.type === 'html') {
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

I couldn't break the fix.

The reported input now gives the expected structure: three lists, each with its HTML block inside the item, and "not in the list" as a paragraph after each. The only differences from the expected output are whitespace.

I rebuilt with `npm run build:esbuild` and ran about 25 new inputs against `lib/marked.esm.js` with `{silent:true}`. Each result matches CommonMark behaviour, as far as I could judge by reading the output. The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The inputs covered:
- **HTML blocks in list items:** `<div>`, `<span>`, `<!-- -->`, `<?php`, `<script>` and `<pre>`, each started on the bullet line or on a continuation line.
- **Lazy lines after an HTML block:** these end the list item, so they become a paragraph outside the list. That includes a following line after `- <div>x</div>`.
- **Unclosed comments and tags:** `- <!-- c\nnot -->\nx` puts `not -->` and `x` in a paragraph outside the list.
- **Blank lines and nesting:** a blank line followed by indented content stays inside the item. A nested list inside the HTML block is treated as literal text, and a following bullet starts a new item.
- **Unindented `<div>` after `- a` or `- > q`:** the block lands outside the list.
- **Inline HTML:** `- <a>x</a>\nlazy` still continues as a lazy line inside the item.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 142 s.
