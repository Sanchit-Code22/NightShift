# Report: case-009

Run: case-009-20261222175622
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
expected: "<ul>\n<li>foo\nbar</li>\n</ul>\n<p>paragraph</p>\n<ol>\n<li>foo\n  bar</li>\n</ol>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested\nbaz</li>\n</ul>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote\nqux</p>\n</blockquote>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
actual:   "<ul>\n<li>foo</li>\n</ul>\n<p>bar</p>\n<p>paragraph</p>\n<ol>\n<li>foo</li>\n</ol>\n<p>  bar</p>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>\n<p>baz</p>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote</p>\n</blockquote>\n</li>\n</ul>\n<p>qux</p>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4969cf28e5; older ones cannot be built).

## Cause
I fixed the bug in `src/Tokenizer.ts`: lazy continuation lines now stay in the list item in all the cases from your example.

**Cause:** in `list()`, `line` on an item's first line still held all the spaces after the marker (for example `    foo` in `-    foo`). On later lines, it is measured from where the item's content starts. The lazy-line check treats 4 or more leading spaces as an indented code block, which a lazy line can't continue. So `bar` was pushed out of the list. The same applied to nested lists and block quotes after several spaces.

**Fix:** on the first line, `line` is now set to the item content (`line = itemContents`), so it is measured the same way as later lines. Real indented code (`-     code`) and headings (`-    # heading`) still end the item. Pedantic mode is unchanged.

**Checks:** after `npm run build:esbuild`, `node .crew/repro.mjs` passes. The spec tests (2063) and unit tests (290) pass with no failures, and ESLint is clean on the changed file. I didn't run the type, UMD or CJS tests. I didn't add a spec test, since you asked me not to change test files.

I re-ran the build, spec tests, unit tests and ESLint on `src/Tokenizer.ts` as a single command with no pipes, and it passed with exit code 0. The fix and summary above are unchanged.

## Fix
Branch crew/case-009-20261222175622, commit 870d0352e70ac5f08fe080e06083fc8ac8993c5a.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..1d2c2608 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -471,6 +471,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
           indent += bulletIndent;
+          // Like the following lines, `line` is relative to the item content, so the
+          // spaces after the marker do not make it look like indented code
+          line = itemContents;
         }
 
         if (blankLine && this.rules.other.blankLine.test(nextLine)) { // Items begin with at most one blank line

```

## Second opinion
Verdict: BROKEN

The reported input now gives the expected output, and the spec tests (2063) and unit tests (290) pass. I did find inputs that the old build got right and the fixed build gets wrong, all involving `<span>` after a wide gap.

I compared `HEAD~1`, the fixed build and the `commonmark` reference on 55,404 generated inputs with `gfm:false`. 1,629 went from wrong to right, and 82 went from right to wrong.

**1. Regression (all 82 cases).** The input is `"-    <span>\nbar\n"`, which I also confirmed with `gfm:true`.
- Expected: `<ul><li><span></li></ul><p>bar</p>`
- Actual: `<ul><li><span>\nbar</li></ul>`

`"- <span>\nbar\n"` already gave this wrong output before the fix. The fix makes the wide-gap form behave the same way.

**2. Output changed, still wrong.** The first two now turn text into a heading or code block:

| Input | Expected | Old build | Fixed build |
|---|---|---|---|
| `"-    > - a\n  ===\n"` | `a\n===` as text in the inner item | `===` as a paragraph after the list | `<h1>a</h1>` |
| `"-    [r]: /u\n===\n"` | `<li>===</li>` | empty item, then `<p>===</p>` | `<li><pre><code>===` |
| `"-    - n\n    ```\nz\n"` | ``n\n```\nz`` as text in the inner item | fence after the list | empty code block inside the inner item, `z` as a paragraph |

`"- [r]: /u\n===\n"` gives the same code block on both builds, so that fault predates the fix.

**3. Unchanged by the fix.** `"-  - # h\n\tbar\n"` still wraps `bar` in `<p>`, although the reference doesn't.

The scripts are `fuzz.mjs` and `pick.mjs` in `.crew/probe/`. Running them also left a copy of the old build in `.crew/probe/old/` and a `fuzz.log`. The required build rewrote the git-ignored files in `lib/`, and `git status` showed no changes to tracked files.

VERDICT: BROKEN — `"-    <span>\nbar\n"` (correct before the fix, wrong now; also with `"10)    <span>\n      bar\n"`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 114 s.
