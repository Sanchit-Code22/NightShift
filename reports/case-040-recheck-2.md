# Report: case-040

Run: case-040-20261223072324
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
expected: "<ul>\n<li>\n<div>\n</li>\n</ul>\n<p>not in the list</p>\n<ul>\n<li>item\n<div>\n</li>\n</ul>\n<p>not in the list</p>\n<ol>\n<li>\n<!-- comment -->\n</li>\n</ol>\n<p>not in the list</p>\n<ul>\n<li>\n<p>item</p>\n<pre>\n</li>\n</ul>\n<p>not in the list</p>\n"
actual:   "<ul>\n<li><div>\nnot in the list\n</li>\n<li><p>item</p>\n<div>\nnot in the list</li>\n</ul>\n<ol>\n<li><!-- comment -->\nnot in the list</li>\n</ol>\n<ul>\n<li><p>item</p>\n<pre>\nnot in the list</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c056df082c; older ones cannot be built).

## Cause
`test:types` fails the same way without my changes, so the failure was already there. I haven't touched `lib/marked.d.ts`.

The fix is in place and `node .crew/repro.mjs` exits 0.

**Cause:**
- **Tokenizer:** In `Tokenizer.list`, a non-indented line after a list item was treated as a lazy paragraph continuation, even when the item's last line was an HTML block start such as `<div>`, `<pre>` or `<!--`. So "not in the list" was pulled into the item.
- **Parser:** After that fix, `- item\n  <div>` still rendered as `item<div>`, because the text token and the HTML block had no line break between them.

**Fix:**
- **`src/Tokenizer.ts`:** The lazy-continuation check now also stops when the previous line is an HTML block start.
- **`src/Parser.ts`:** The `html` case now adds a `\n` before an HTML block when the preceding text token ended in a newline.

**Checks:**
- `build:esbuild` succeeds.
- `test:specs` passes (1965 tests).
- `test:unit` passes (223 tests).
- `test:types` fails with TS7016 (it can't find a declaration file for `marked` in `test/types/walk-tokens.ts`). I stashed my changes and re-ran it on the base commit, and it fails identically. This failure is outside the task, and I left it alone.

I didn't run lint, the CJS/UMD tests or `test:recheck`. The tokenizer change only adds a lookahead test I didn't check for backtracking, but it reuses `htmlBeginRegex`, which the loop already applies to the next line.

## Fix
Branch crew/case-040-20261223072324, commit 01761f50324b12f5762c0569262a5564264b1b08.
Changed files: src/Parser.ts, src/Tokenizer.ts
```diff
diff --git a/src/Parser.ts b/src/Parser.ts
index e4949042..6e145cf4 100644
--- a/src/Parser.ts
+++ b/src/Parser.ts
@@ -93,6 +93,10 @@ export class _Parser<ParserOutput = string, RendererOutput = string> {
           break;
         }
         case 'html': {
+          // keep the line break between a tight text line and a following html block
+          if (i > 0 && tokens[i - 1].type === 'text' && tokens[i - 1].raw.endsWith('\n') && !out.endsWith('\n')) {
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
Verdict: BROKEN

The fix handles the reported input, but a close variant still gives the wrong output.

I rebuilt with `npm run build:esbuild` and probed with `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The reported input now matches the expected HTML. Several variants also come out right:
- `- <div>\n  inside\n\nafter`
- `- <div>\nfoo\n- b`
- `- <script>\nfoo\n\nbar`
- `- <!-- c\nfoo -->\nbar`
- `- <div>\n\n  para\n\nout`
- `> - <div>\n> out`
- `- a\n<div>\nb`

The fix seems to apply only when the unindented line comes directly after the line holding the opening HTML tag. If an indented continuation line sits in between, the unindented line is still pulled into the list item:

| Input | Actual | CommonMark |
|---|---|---|
| `- <div>\n  x\nout` | `out` inside `<li>` | `out` is a separate `<p>` after the list |
| `- <div>\n  x\n  y\nout` | `out` inside `<li>` | `out` is a separate `<p>` after the list |
| `1. <pre>\n   code\nout` | `out` inside `<li>` | `out` is a separate `<p>` after the list |
| `- <div>\n  - nested\nout` | `out` inside `<li>` | `out` is a separate `<p>` after the list |
| `1. <pre>\n   code\n</pre>\nout` | `</pre>\nout` inside `<li>` | list closes before `</pre>` |

That last row is a case where the unindented line is `</pre>`.

The lazy continuation here wrongly applies to an HTML block. In CommonMark only paragraphs can take lazy continuation. These cases would be fixed by checking the item's whole content for an open HTML block, not just its first line.

VERDICT: BROKEN
Inputs with wrong output:
- `- <div>\n  x\nout`
- `- <div>\n  x\n  y\nout`
- `1. <pre>\n   code\nout`
- `- <div>\n  - nested\nout`
- `1. <pre>\n   code\n</pre>\nout`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 105 s.
