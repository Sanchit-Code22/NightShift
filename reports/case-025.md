# Report: case-025

Run: case-025-20261222183317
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
expected: "<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>foo</p>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n</blockquote>\n<p>bar</p>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n</blockquote>\n<p>baz</p>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\n<p>qux</p>\n<blockquote>\n<p>quux</p>\n</blockquote>\n"
actual:   "<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>foo</p>\n</blockquote>\n<blockquote>\n<ol>\n<li></li>\n</ol>\n<p>bar</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>baz</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li></li>\n</ul>\n<p>qux\nquux</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 533f4f734c; older ones cannot be built).

## Cause
I fixed the bug, and `.crew/repro.mjs` now exits 0. `npm run test:unit && npm run test:lint` still fails, but only at the lint step.

**Cause:** when a block quote ended in a list, `blockquote()` in `src/Tokenizer.ts` kept going even if the list didn't take the next line. A line such as `foo` was then parsed inside the block quote.

**Fix:** the loop now continues only if the next leftover line starts with `>`; otherwise the block quote ends. This also moves `foo` outside the block quote when it follows `> - # h` or an unclosed code fence in a list item, which I believe matches CommonMark.

**Checks:**
- **Tests and types:** the unit tests (243), spec tests (2013) and TypeScript check (`tsc --noEmit`) pass.
- **Lint:** `npm run test:lint` reports one error, a `space-before-function-paren` spacing problem at line 27 of `.crew/repro.mjs`. That is the supplied repro test, which I didn't edit and you asked me not to change.
- **Lint without `.crew/`:** ESLint passes on the rest of the project.

If you want the full lint command to pass, you'd need to fix that spacing or exclude `.crew/` from ESLint.

## Fix
Branch crew/case-025-20261222183317, commit 3543b7dbd787c1b47e28ebeb2d9ecf4a1d4b0db8.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 39ea1149..fd3d2ac2 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -338,7 +338,13 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             text = `${text}\n${consumed}`;
           }
           lines = lines.slice(consumedCount);
-          continue;
+
+          // As with a nested blockquote above, only a leftover line that starts
+          // with '>' still belongs to this blockquote.
+          if (lines.length > 0 && this.rules.other.blockquoteStart.test(lines[0])) {
+            continue;
+          }
+          break;
         }
       }
 

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but trailing spaces after an empty list marker still produce the same bug.

**Still broken**

| Input | Actual (the old code gave the same) | Expected (commonmark.js) |
|---|---|---|
| `"> -  \nfoo\n"` (two or more spaces) | `foo` inside the blockquote | `foo` after the blockquote |
| `"> 1.   \nfoo\n"` | same fault | same |
| `"> *    \nfoo\n"` | same fault | same |
| `"> > -  \nfoo\n"` | same fault | same |
| `">  -  \nfoo\n"` | same fault | same |

The lexer splits `> -  ` into a `list` token followed by a `space` token. The fix only handles the case where the blockquote's last token is a list or nested blockquote. Here it is `space`, so `foo` is still pulled into the blockquote. One trailing space, and the top-level `-  \nfoo`, both work.

**Behaviour the fix made worse**

In these inputs commonmark.js keeps the last line inside the blockquote. The old output did too, though not in the right place within it. The new output moves the line outside:

- `"> - a\n      foo\nbar\n"`: `<p>bar</p>` now comes after the blockquote.
- `"> 1. a\n       x\ny\n> z\n"`: one blockquote now becomes blockquote, `<p>y</p>`, then a second blockquote containing `z`.
- `"> - a\n>       code\nfoo\n"`, `"> - a\n    # h\nc\n"`, `"> - a\n    ***\nc\n"`: the last line now lands outside.

Both old and new output are wrong for these, so the root fault predates the fix. It seems to be that the list doesn't take the lazy line after an indented continuation.

**What held**
- The spec tests (2013) and unit tests (243) pass.
- In 3,844 generated inputs, none went from matching commonmark.js to not matching it. That comparison can't see the changes above, because the old output didn't match either.
- Some other changed outputs differ from commonmark.js only because it has no GFM tables, or because of list-item handling that was already wrong.
- The empty-marker cases also come out right with `pedantic`, `breaks` and `gfm: false` (checked against the old output,

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 123 s.
