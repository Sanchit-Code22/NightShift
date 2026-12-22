# Report: case-048

Run: case-048-20261222191509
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
A lazy continuation line inside a list item could be read as a setext underline, which made `- foo\n===` turn into an `<h1>`. I fixed it in `src/Tokenizer.ts`.

**Cause:** the list tokenizer appends a lazy continuation line, like `===` after `- foo`, to the item's content as-is. The item content was then lexed again, and `foo\n===` matched the setext heading rule. CommonMark says a lazy line can't be a setext underline.

**Fix:** in `list()`, a lazy continuation line that looks like an underline (`=+` or `-+`, up to 3 leading spaces) is now prefixed with 4 spaces before being appended. That puts it outside the setext rule, so it stays paragraph text.

**Checks:**
- `.crew/repro.mjs` now prints PASS.
- The spec tests (`npm run test:specs`) passed. I only saw the last 8 lines of that output, so I didn't see the pass count.
- The unit tests passed: 1927 of 1927.

I didn't run lint, the type checks or the redos check.

The build, spec tests and unit tests now pass as one run: `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0. The fix in `src/Tokenizer.ts` is unchanged, and the repro printed PASS in the earlier run.

## Fix
Branch crew/case-048-20261222191509, commit d99969f21b435c27600afb740a91fb1a2532825f.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..ba68bd1b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,7 +454,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
-              itemContents += '\n' + nextLine;
+              // a lazy continuation line cannot be a setext underline; indent it so it stays paragraph text
+              itemContents += '\n' + (/^ {0,3}(?:=+|-+) *$/.test(nextLine) ? '    ' + nextLine.trimStart() : nextLine);
             }
 
             blankLine = !nextLine.trim();

```

## Second opinion
Verdict: BROKEN

The fix breaks on nested lists. I could not break it on single-level lists.

Probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. I used `{silent:true}` and did not change any other file.

**Wrong output**
- `"- a\n  - b\n===\n"` gives `<ul><li>a<ul><li><h1>b</h1></li></ul></li></ul>`. The expected output is `<li>b\n===</li>`, because a setext underline cannot be a lazy continuation line. This is the same bug as the reported one, one nesting level down.
- `"- a\n  - b\n    ===\n"` also gives `<h1>b</h1>`. I'm not sure this one is wrong, because the underline is indented inside `b`'s content, so it may be a valid setext heading.

I did not check whether the nested case was already wrong before the fix.

**Correct output**
- The reported input `"- foo\n===\n"` gives `<li>foo\n===</li>`.
- Ordered lists (`1.`, `10.`), a following line (`bar`), `- foo\n- bar\n===`, `=== x`, a one-space indent and a blockquote parent all give correct output.
- A two-space indent (`- foo\n  ===`) still gives `<h1>`, and `- foo\n  ---` gives `<h2>`. Both are correct.
- `- foo\n---\n` still gives a list followed by `<hr>`, which is correct.
- `- a\n  - b\n  ===` gives `b\n===` as text, which is correct.

VERDICT: BROKEN — `"- a\n  - b\n===\n"` (and possibly `"- a\n  - b\n    ===\n"`) gives `<h1>b</h1>` inside the nested list item.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
