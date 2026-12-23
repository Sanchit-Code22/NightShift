# Report: case-040

Run: case-040-20261222221408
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
`npm run test:types` now passes. The earlier failure was only the missing `lib/marked.d.ts`, which the full `npm run build` generates. It was not caused by my changes.

I made no further edits in this round. The fix is still the two source changes:
- **`src/Tokenizer.ts`:** a list item now ends when the previous line starts an HTML block, so a non-indented line after `<div>`, `<pre>` or a comment is no longer treated as lazy continuation.
- **`src/Parser.ts`:** a `\n` is now emitted between a `text` token and a directly following block html token, which gives `item\n<div>`.

Checks:
- `node .crew/repro.mjs` exits 0.
- `npm run test:specs` passes all 1965 tests.
- `npm run test:unit` passes all 223 tests.
- `npm run build` and `npm run test:types` pass.
- I did not run lint or the full `npm test`.
- `git status` shows only the two source files modified. `lib/` and `man/marked.1` are not showing as changed.

## Fix
Branch crew/case-040-20261222221408, commit ed114a5e568dcb6291b9497554b53483c5314909.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..68ddbb5e 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -106,6 +106,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
         }
         case 'text': {
           out += this.renderer.text(token);
+          // a block html token directly after loose text needs a line break between them
+          if (tokens[i + 1]?.type === 'html' && (tokens[i + 1] as Tokens.HTML).block) {
+            out += '\n';
+          }
           break;
         }
 
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ae62ad8..730752bd 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -455,6 +455,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
               if (fencesBeginRegex.test(line)) {
                 break;
               }
+              if (htmlBeginRegex.test(line)) {
+                break;
+              }
               if (headingBeginRegex.test(line)) {
                 break;
               }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now produces the expected HTML. It matches the expected output once whitespace between tags is ignored.

I built with `npm run build:esbuild` and ran about 19 new inputs through `new Marked({silent:true}).parse()`. The script is `.crew/probe/a.mjs`. `npm run test:specs` also exits 0.

The new inputs covered:
- **Block starts inside a list item:** `<div>`, `<pre>`, `<script>`, `<!-- -->`, `<?php`, `<![CDATA[`, `<br>`, `<p>hi</p>`, `<custom-tag>` and `[x] <div>`.
- **Indentation and nesting:** indented and nested items, an item inside a blockquote, and an item inside another list item.
- **Continuation:** a block that continues on indented lines, a blank line followed by an indented paragraph, and an unindented `</div>` after the item.

In every case the HTML block ended where the list item ended, and the following unindented line went outside the list.

Two inputs that already worked still work. `- <span>x</span>\nlazy` and `- <custom-tag>\nlazy` keep the lazy line inside the item.

- **Lazy continuation:** the inline-HTML and type-7 cases above keep the lazy line in the item, as CommonMark does.
- **Unindented `</div>`:** after `- <div>\n  inside\n</div>`, the `</div>` line starts a new HTML block outside the list. That follows CommonMark.

The working tree had no source changes, so the fix was already in place when I started. The build rewrote the git-ignored `lib/` files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 104 s.
