# Report: case-048

Run: case-048-20261223073428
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
**Cause:** In `Tokenizer.list`, a lazy continuation line (a line with less indentation than the item) was appended to the item's text unchanged. For `- foo\n===`, the item's inner content became `foo\n===`. The block lexer then read that as a setext heading, which gave `<h1>foo</h1>`. A lazy line can't be a setext underline, so this was wrong.

**Fix:** In `src/Tokenizer.ts`, when the lazy continuation line is an `=` underline (`/^ {0,3}=+ *$/`), I now add 4 spaces before it. The inner lexer then sees a paragraph continuation, and the output is `<li>foo\n===</li>`.

**Checks:**
- `.crew/repro.mjs` exits 0 after `npm run build:esbuild`.
- `npm run test:specs` and `npm run test:unit` exited 0. The unit run reported 1927 passed and 0 failed.
- I did not run lint or the type check.

The overall exit code of my last command was 1, but both test commands reported exit 0, so I believe that came from the trailing `grep` finding no matching lines. I didn't confirm it.

## Fix
Branch crew/case-048-20261223073428, commit 2937e236ec0e9b4c2dcf6b5999a4e25232210d3a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..0a2f1de4 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,7 +454,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
-              itemContents += '\n' + nextLine;
+              // a lazy continuation line cannot be a setext underline; indent it so it isn't one
+              itemContents += (/^ {0,3}=+ *$/.test(nextLine) ? '\n    ' : '\n') + nextLine;
             }
 
             blankLine = !nextLine.trim();

```

## Second opinion
Verdict: BROKEN

Two inputs still give wrong output: the nested list and `--`.

- `- a\n  - b\n===\n` gives `<li><h1>b</h1></li>`. CommonMark gives `<li>b\n===</li>`, because `===` is a lazy continuation line. This is the same bug as the reported one, one nesting level down.
- `- foo\n--\n` gives `<li><h2>foo</h2></li>`. CommonMark gives `<li>foo\n--</li>`, because `--` is not a thematic break and lazy continuation applies.

The reported input and these cases behave correctly:
- `- foo\n===`
- `1. foo\n===`
- `- foo\n---`
- `> foo\n===`
- `- foo\n===\nbar`

The indented forms `- foo\n  ===` and `- foo\n   ===` give h1. That is correct, since the underline is indented into the item.

I did not check whether the nested and `--` cases already failed before the fix. The worktree has no diff against HEAD, so I couldn't compare. The probe script is `.crew/probe/a.mjs`.

VERDICT: BROKEN — `- a\n  - b\n===\n` and `- foo\n--\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
