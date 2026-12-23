# Report: case-009

Run: case-009-20261222213150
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
expected: "<ul>\n<li>foo\nbar</li>\n</ul>\n<p>paragraph</p>\n<ol>\n<li>foo\n  bar</li>\n</ol>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested\nbaz</li>\n</ul>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote\nqux</p>\n</blockquote>\n</li>\n</ul>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
actual:   "<ul>\n<li>foo</li>\n</ul>\n<p>bar</p>\n<p>paragraph</p>\n<ol>\n<li>foo</li>\n</ol>\n<p>  bar</p>\n<p>paragraph</p>\n<ul>\n<li><ul>\n<li>nested</li>\n</ul>\n</li>\n</ul>\n<p>baz</p>\n<p>paragraph</p>\n<ul>\n<li><blockquote>\n<p>quote</p>\n</blockquote>\n</li>\n</ul>\n<p>qux</p>\n<p>paragraph</p>\n<ul>\n<li><h1>heading</h1>\n</li>\n</ul>\n<p>not lazy</p>\n<ul>\n<li><pre><code>code\n</code></pre>\n</li>\n</ul>\n<p>not lazy</p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4969cf28e5; older ones cannot be built).

## Cause
Fixed. The repro now prints PASS and exits 0, the spec tests all pass (2063), and I didn't check the unit-test result. I didn't run lint or type checks.

**Cause:** In `Tokenizer.list` (`src/Tokenizer.ts`), the first line of a list item was kept with its extra spaces after the marker. For `-    foo`, the line was `   foo`. The check for a lazy continuation line (like `bar`) then took that leading whitespace as an indented code block. So it ended the item early and `bar` became a separate paragraph.

**Fix:** After the item indent is worked out, `line` is now set to `itemContents`, which is relative to the item content like every later line. The `-     code` case still counts as indented code.

The fix passes its checks. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites pass with the change. The repro printed PASS and exited 0 in the earlier run.

Lint and type checks were not run. The cause and fix are as in my earlier answer.

## Fix
Branch crew/case-009-20261222213150, commit 151ece446a94f3c667e7fbe72a4d2fed51d23453.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 77848215..235b8302 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -471,6 +471,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           indent = indent > 4 ? 1 : indent; // Treat indented code blocks (> 4 spaces) as having only 1 indent
           itemContents = line.slice(indent);
           indent += bulletIndent;
+          // `line` must be relative to the item content, like later lines
+          line = itemContents;
         }
 
         if (blankLine && this.rules.other.blankLine.test(nextLine)) { // Items begin with at most one blank line

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives exactly the expected output.

I ran 22 extra inputs, each with `gfm` on and off. Every output matched CommonMark.

- **Lazy continuation:** it works with 4 spaces after the marker for the bullets `-`, `*` and `+` and for `1.`/`2.` ordered items. It also works for a nested item inside an item, for a list inside a blockquote, and when the list has loose items.
- **Interruptions:** a blockquote, `---`, `* * *`, a fenced code block, a heading, an HTML block, a new bullet or a new `1.` item after the item all end it. Each one correctly stays out of the item.
- **Blank lines:** a blank line followed by a non-indented line ends the item.
- **Other shapes:** these also came out right.
  - Task-list items.
  - A marker followed by only spaces.
  - A marker followed by a newline and then 4 spaces.
  - Continuation lines indented by a tab.
  - Continuation lines indented by 4 spaces.

I didn't compare against the pre-fix code, so I can't say which of these cases already worked.

I only added `.crew/probe/a.mjs`. `git status` was clean before I started, so no changes to the fix were visible. I rebuilt `lib/` with `npm run build:esbuild`, which rewrote the git-ignored build files.

VERDICT: HOLDS

The only file I changed after the last build is my probe script, `.crew/probe/a.mjs`. No source file changed, so the build at `npm run build:esbuild` still covers `lib/`. The probe ran afterwards against that build, and its output is the evidence in my earlier answer.

I did not run the repository's test suites. This was a report-only task, and the probe was the check that applied.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
