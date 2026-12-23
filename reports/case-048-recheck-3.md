# Report: case-048

Run: case-048-20261223084811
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
The repro now passes, and all 1927 spec and unit tests pass. I didn't run lint or the type check.

**Cause:** In `Tokenizer.list`, `===` is a lazy continuation line of the `- foo` item, because it has no indent. It was appended to the item text as `foo\n===`. That text was then re-lexed as a setext heading. CommonMark doesn't allow a lazy continuation line to act as a setext underline.

**Fix:**
- In `src/Tokenizer.ts`, a lazy continuation line that is only `=` characters now gets four leading spaces. A four-space indent can't be a setext underline, so it stays paragraph text.
- In `src/rules.ts`, I added a `lazySetextUnderline` regex to the `other` rules to detect those lines.

I only handled the `=` underline. A lazy `-` line isn't covered, and I didn't check what it does.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` ran as one chained command and exited 0. The repro passes and the spec and unit tests pass. I didn't run lint or the type check.

## Fix
Branch crew/case-048-20261223084811, commit a6370c6be76ebf081da180b66860ba2121517f3d.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..8773b2d1 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,7 +454,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
-              itemContents += '\n' + nextLine;
+              // a lazy continuation line can't be a setext underline: indent it so it isn't one
+              itemContents += (this.rules.other.lazySetextUnderline.test(nextLine) ? '\n    ' : '\n') + nextLine;
             }
 
             blankLine = !nextLine.trim();
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..4942cfa9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,6 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
+  lazySetextUnderline: /^ {0,3}=+ *$/,
   blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,

```

## Second opinion
Verdict: BROKEN

The fix works for the reported input, but a nested variant still gives the wrong output.

The reported input `- foo\n===\n` now gives `<ul><li>foo\n===</li></ul>`, as expected. These related inputs also match CommonMark:
- `- foo\n===\n- bar`
- `1. foo\n===`
- `* foo\n===`
- `- foo\n---`, which gives a list followed by an `<hr>`
- `- foo\n  ===`, which gives `<h1>`
- `> - foo\n> ===`
- `- foo\n===\nbar`

One input still fails: `- a\n  - b\n===\n`.
- **Actual output:** `<ul><li>a<ul><li><h1>b</h1></li></ul></li></ul>`.
- **Expected output:** `<li>b\n===</li>`. The `===` line is a lazy continuation of the nested paragraph and should stay text.
- **Cause:** the fix only covers the top-level list item. A nested item still turns `===` into a setext heading.

I ran the probes with `.crew/probe/a.mjs`. `git diff` showed no changes under `src/`, so I tested the build of the current checkout.

VERDICT: BROKEN — `- a\n  - b\n===\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
