# Report: case-048

Run: case-048-20261223141602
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
expected: "<ul>\n<li>foo\n===</li>\n</ul>\n"
actual:   "<ul>\n<li><h1>foo</h1>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 091d5f96c3; older ones cannot be built).

## Cause
Fixed. The repro now passes, and the spec tests and unit tests all pass (1927 tests, 0 failures). I didn't run lint or the type check.

**Cause:** In a list item, a lazy continuation line is one that isn't indented to the item's content. The list tokenizer appended such a line to the item text as it was. For `- foo\n===`, the item text became `foo\n===`. When that text was lexed on its own, the `===` looked like a setext heading underline, so `foo` became an `<h1>`. A lazy line should stay paragraph text.

**Fix:**
- In the lazy-continuation branch of `list()` in `src/Tokenizer.ts`, a line that is only `=`s is now indented by 4 spaces before it is appended. That keeps it from matching as a setext underline.
- I added a `lazySetextUnderline` regex to `src/rules.ts` for that check.

Only lazy `=` lines are changed. `-` lines were already handled by the hr and bullet checks.

The fix holds. I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command with no pipe, and it exited 0. The earlier run didn't give a clean verdict because I piped its output.

The output was too long to show in full, so I'm going by the exit code. The earlier run had already shown the repro passing and 1927 unit tests with 0 failures.

## Fix
Branch crew/case-048-20261223141602, commit 030f338a035de5cda465f93521ae76609fc68a4b.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..cfbff7e1 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,6 +454,10 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
+              // a lazy line cannot be a setext underline; indent it so it stays paragraph text
+              if (this.rules.other.lazySetextUnderline.test(nextLine)) {
+                nextLine = '    ' + nextLine.trimStart();
+              }
               itemContents += '\n' + nextLine;
             }
 
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..c2b20925 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -55,6 +55,7 @@ export const other = {
   leadingSpaceTab: /^[ \t]+/,
   multipleSpaceGlobal: /\s+/g,
   blankLine: /^[ \t]*$/,
+  lazySetextUnderline: /^ {0,3}=+ *$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,

```

## Second opinion
Verdict: BROKEN

The fix holds for the reported input, but a nested variant of it still gives the old wrong output.

Probe script: `.crew/probe/a.mjs`. I built with `npm run build:esbuild` and ran it with `gfm` on and off. Both gave the same results.

**Reported input, now correct.** `- foo\n===\n` gives `<ul><li>foo\n===</li></ul>`. These variants also behave correctly:
- `* foo\n===`, `1. foo\n===`, and `- foo\n====\n- bar`.
- `- foo\nbar\n===` and `- foo\n=== x`.
- `- [ ] foo\n===` (the `[ ] foo` line stays as text with `gfm:false`).
- `- foo\n\n===`, which gives a list followed by `<p>===</p>`.

**Unchanged behaviour, still correct:**
- `foo\n===` still gives `<h1>`.
- `- foo\n  ===` (indented) still gives `<h1>` inside the item.
- `- foo\n  ---` still gives `<h2>`.
- `> foo\n===` still gives a paragraph inside the blockquote.

**Still wrong: a nested list item followed by an unindented `===` line.**
- `- a\n  - b\n===\n` gives `<ul><li>a<ul><li><h1>b</h1></li></ul></li></ul>`.
- Per CommonMark, the `===` is a lazy continuation of `b`'s paragraph. The expected output is `<li>b\n===</li>`.
- The same input is also wrong with `gfm:false`.

The outer item gets this right, so the fix doesn't cover nested items. I didn't test deeper nesting or a blockquote containing a list.

VERDICT: BROKEN — `- a\n  - b\n===\n` (output has `<h1>b</h1>` instead of `b\n===`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
