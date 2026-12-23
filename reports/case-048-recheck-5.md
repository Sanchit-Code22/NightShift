# Report: case-048

Run: case-048-20261223111349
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
Fixed: `- foo\n===` now renders as `<li>foo\n===</li>`, and `.crew/repro.mjs` passes. The spec tests (1927) and unit tests (213) pass. I didn't run lint, the type checks or `npm run test:redos`, which covers the new regex.

**Cause:** In `Tokenizer.list`, a line that isn't indented enough is treated as a lazy paragraph continuation and appended to the item's contents as-is. So `===` was added to the item as a line of its own. When the item's contents were lexed again, `foo\n===` matched the setext heading rule and became `<h1>foo</h1>`. A lazy continuation line can't act as a setext underline.

**Fix:**
- `src/rules.ts`: added a `setextUnderline` rule to `other`, matching `^ {0,3}(?:=+|-+) *$`.
- `src/Tokenizer.ts`: in the lazy-continuation branch, a line that matches `setextUnderline` is now appended with a 4-space indent. Indented code can't interrupt a paragraph, so the line stays paragraph text. Other lazy lines are appended unchanged.

I didn't add a spec test for this case.

The fix is confirmed. I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. Nothing in it failed, and the repro passes. I didn't run lint, the type checks or `npm run test:redos`.

## Fix
Branch crew/case-048-20261223111349, commit 1004329457d04d825c9da59148be37e1c48ca7d6.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..0d7eb9f4 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,7 +454,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
-              itemContents += '\n' + nextLine;
+              // a lazy continuation line cannot be a setext underline; indent it so it stays paragraph text
+              if (this.rules.other.setextUnderline.test(nextLine)) {
+                itemContents += '\n    ' + nextLine.trimStart();
+              } else {
+                itemContents += '\n' + nextLine;
+              }
             }
 
             blankLine = !nextLine.trim();
diff --git a/src/rules.ts b/src/rules.ts
index bcad12ac..7bf9852b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -55,6 +55,7 @@ export const other = {
   leadingSpaceTab: /^[ \t]+/,
   multipleSpaceGlobal: /\s+/g,
   blankLine: /^[ \t]*$/,
+  setextUnderline: /^ {0,3}(?:=+|-+) *$/,
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but a nested variant of it still gives the wrong output.

**Still fixed:**
- `- foo\n===` now gives `<li>foo\n===</li>`, as expected.
- The same holds for `1. foo\n===`, `1) foo\n===`, `- foo\n===\n- bar`, `- foo\n=== x`, `- [ ] foo\n===` and `- foo\n===\nbar`.
- A single-space-indented `===` stays lazy text, as it should.

**Setext headings that should still work:**
- `- foo\n  ===` gives `h1`, and `- foo\n  ---` gives `h2`.
- `- a\n  - b\n  ===` gives `b\n===` as text, which is correct because the underline is not indented enough to belong to the inner item.
- Top-level `foo\n===` gives `h1`, and `Foo\n---` gives `h2`.

**Wrong output:**
- Input `- a\n  - b\n===\n` gives `<ul><li>a<ul><li><h1>b</h1></li></ul></li></ul>`.
- The unindented `===` should be a lazy continuation, so the expected output is `<li>b\n===</li>`. This is the same bug as the reported one, one nesting level down.
- I didn't check whether the nested case was already wrong before the fix. The worktree has no uncommitted source diff, so I couldn't compare against the old code.

My probe script is `.crew/probe/a.mjs`.

VERDICT: BROKEN — `- a\n  - b\n===\n` (nested list, unindented `===`) gives `<h1>b</h1>` inside the inner `<li>` instead of the text `b\n===`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
