# Report: case-016

Run: case-016-20261223132339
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
expected: "<pre><code>a\n</code></pre>\n<p>b</p>\n<pre><code>a\n</code></pre>\n<p>b</p>\n<pre><code class=\"language-js\">a\n</code></pre>\n<p>b</p>\n<pre><code></code></pre>\n<p>b</p>\n<pre><code>a\n</code></pre>\n<pre><code>a\n</code></pre>\n<p>b</p>\n<blockquote>\n<pre><code>a\n</code></pre>\n<p>b</p>\n</blockquote>\n<ul>\n<li><pre><code>a\n</code></pre>\n<p>b</p>\n</li>\n</ul>\n<pre><code>a\n```\tx\nb\n</code></pre>\n<pre><code>a\n~~~\t\nb\n</code></pre>\n<pre><code>a\n~~~\t\nb\n</code></pre>\n"
actual:   "<pre><code>a\n```\t\nb\n\n~~~\na\n~~~ \t\nb\n\n````js\na\n`````\t \t\nb\n\n</code></pre>\n<pre><code>b\n\n</code></pre>\n<p>a</p>\n<pre><code>\n~~~\na\n  ~~~\t\nb\n\n&gt; ```\n&gt; a\n&gt; ```\t\n&gt; b\n\n- ```\n  a\n  ```\t\n\n  b\n\n</code></pre>\n<p>a</p>\n<pre><code class=\"language-x\">b\n</code></pre>\n<pre><code>a\n~~~\t\nb\n</code></pre>\n<pre><code>a\n~~~\t\nb\n</code></pre>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 5b6faee492; older ones cannot be built).

## Cause
**Cause:** The closing-fence part of the `fences` regex in `src/rules.ts` allowed only spaces after the fence (` *`). A closing fence followed by a tab wasn't recognized, so the code block ran on and swallowed the following content.

**Fix:** I changed ` *` to `[ \t]*` in that regex. After rebuilding with `npm run build:esbuild`, `node .crew/repro.mjs` prints PASS and exits 0. `npm run test:specs` passes all 2039 tests. I did not run the unit tests, lint or type checks.

The fix works. `npm run build:esbuild && npm run test:specs`, run on its own, exited 0. Together with the earlier repro run (PASS), that confirms the change. I didn't run the unit tests, lint or type checks.

## Fix
Branch crew/case-016-20261223132339, commit 17c4c09fe480357ea8e34f58cb843655e93f1672.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 2297cc1a..d9548bb0 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -127,7 +127,7 @@ export const other = {
 
 const newline = /^(?:[ \t]*(?:\n|$))+/;
 const blockCode = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
-const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*) *(?=\n|$)|$)/;
+const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*)[ \t]*(?=\n|$)|$)/;
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After `npm run build:esbuild`, I ran 21 new and variant inputs through `new Marked({gfm:true,silent:true}).parse`, and every output was correct.

- **Closers with trailing whitespace:** a closing fence followed by a tab or by mixed spaces and tabs closes the block for backtick and tilde fences, with 3-space indentation, and inside blockquotes. An empty fenced block, a closer at end of input and CRLF line endings also work.
- **Closers that must stay open:** a closing fence followed by text (`` ```\tx ``) or by a different fence character (`~~~`) does not close the block. A closer with a non-breaking space or form feed after it also stays open, since CommonMark allows only spaces and tabs there.
- **Cases that used to work:** a 4-space-indented fence is still an indented code block. A backtick fence with a backtick in its info string is still not a fence. Back-to-back fenced blocks and a list item with a fence in it behave correctly.
- **Existing tests:** `npm run test:specs` exited 0, and `npm run test:unit` passed 2039 of 2039.

I did not run the full reported input as a single document. The sandbox flagged one refusal during the test run (a macOS Launch Services lookup). Both test commands still exited 0.

I only added `.crew/probe/p.mjs`, and the build rewrote the ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
