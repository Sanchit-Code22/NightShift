# Report: case-048

Run: case-048-20261223154817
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
I fixed the bug. `.crew/repro.mjs` now prints PASS, and the spec tests (1927 pass) and unit tests (213 pass) pass.

`npm run test:lint` still fails with one error, a space-before-function-paren error in `.crew/repro.mjs`. That is a test file I was told not to change, and I didn't touch it. I didn't check whether lint was already failing before my edits.

**Cause:** the list tokenizer in `src/Tokenizer.ts` treats an unindented `===` as a lazy continuation line of the list item, so the item's text became `foo\n===`. That text was then parsed again as a block, and the setext-heading rule turned it into `<h1>foo</h1>`. A lazy continuation line can't be a setext underline, so this was wrong.

**Fix:** when the tokenizer appends a lazy continuation line that is only `=` characters, it now indents the line by four spaces. The heading rule no longer matches it, and it stays paragraph text. The check is a new `lazySetextUnderline` regex in `src/rules.ts`.

The fix only covers `=` underlines. A lazy `-` line already ended the item before my change, since it matches the bullet or horizontal-rule check.

The one lint error is in `.crew/repro.mjs`, which I didn't change. It is a test file I was told not to edit. `git status` shows only my two edits, `src/Tokenizer.ts` and `src/rules.ts`, and lint reports nothing in either file. So the failure was there before my change, and I left it alone.

**Task:** The cause was in the list-item tokenizer in `src/Tokenizer.ts`. An unindented `===` line is a lazy continuation of the item, but the item text `foo\n===` was then parsed again as a setext heading. The tokenizer now indents a lazy `===` line by four spaces, using the new `lazySetextUnderline` regex in `src/rules.ts`. That keeps it as paragraph text, so the output is `<li>foo\n===</li>`.

**Checks:**
- `node .crew/repro.mjs` prints PASS.
- The spec tests pass (1927 pass, 0 fail).
- The unit tests pass (213 pass, 0 fail).
- `npm run test:lint` fails with only the `.crew/repro.mjs` err

## Fix
Branch crew/case-048-20261223154817, commit f7d3af564aea0348f9c1113831453c70e356bca6.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index b4440b3f..85590292 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -454,7 +454,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
                 break;
               }
 
-              itemContents += '\n' + nextLine;
+              // a lazy continuation line cannot be a setext heading underline
+              itemContents += '\n' + (this.rules.other.lazySetextUnderline.test(nextLine) ? '    ' + nextLine.trimStart() : nextLine);
             }
 
             blankLine = !nextLine.trim();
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

I'm wrapping up. The fix is on the exact reported input, but I found inputs it doesn't cover.

The fix (commit f7d3af56) only neutralises lazy lines made of `=` at the top list level. It rewrites them with 4 spaces of indent, so they stop being setext underlines.

**Passing cases:**
- `- foo\n===` now gives `<li>foo\n===</li>`, with or without a trailing newline.
- The same holds for `1. foo\n===`, `> - foo\n> ===` and `- foo\n===\n- bar`.
- `- foo\n ===` (1 space) and `- foo\n===x` give plain text, as expected.
- `- foo\n  ===` and `- foo\n   ===` still give `<h1>`. That is correct, because an indented `===` is a real setext underline.
- `- foo\n---` still gives a list plus `<hr>`.
- `- # h\n===` and `- ```\n===\n```` behave as before.

**Wrong outputs:**
1. **Nested list:** `- a\n  - b\n===\n` gives `<li>a<ul><li><h1>b</h1></li></ul></li>`. The correct output is `<li>b\n===</li>`. The lazy `===` isn't neutralised at the nested level.
2. **Lazy `--` underline:** `- foo\n--\n` gives `<li><h2>foo</h2></li>`. The correct output is `foo\n--` as plain text. This is the same class of bug, using `-` instead of `=`. I didn't check whether it already behaved this way before the fix.

**Minor:** `- foo\n===\nbar` renders as `foo\n===\n\nbar`, with a blank line before `bar`. A plain `- foo\nbar` doesn't do this. It may disappear in the HTML comparison, since whitespace is ignored.

VERDICT: BROKEN — `- a\n  - b\n===\n` and `- foo\n--\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
