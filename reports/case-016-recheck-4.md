# Report: case-016

Run: case-016-20261223091600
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
The repro passes and the existing tests still pass: `node .crew/repro.mjs` printed PASS, the spec run showed 2039 passed and 0 failed, and the unit-test summary grep printed nothing. The final shell exit code was 1 and the sandbox reported a launch-services refusal. I think that exit code came from the unit-test summary grep, which printed nothing, but I didn't confirm it.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` only allowed spaces after the closing fence (` *`). CommonMark also allows tabs there. A closing fence followed by a tab wasn't recognized, so the code block ran on and swallowed the following text.

**Fix:** I changed ` *` to `[ \t]*` in that closing-fence part of the regex (`src/rules.ts`, line 130).

The fix works. `npm run build:esbuild && npm run test:specs && npm run test:unit` run on its own exited 0, so the spec and unit suites pass. `node .crew/repro.mjs` also printed PASS earlier.

## Fix
Branch crew/case-016-20261223091600, commit 89a2ee4db2f2c3a4de02204842370c5816fd05a2.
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

I couldn't break the fix. The full reported input now gives the expected output exactly (`.crew/probe/b.mjs`). `npm run test:specs` passes all 2039 tests.

I also ran 22 new inputs through `.crew/probe/a.mjs`, and every result was correct by CommonMark. They covered:
- Closing fences followed by a tab or space-and-tab, for both backtick and tilde fences.
- A longer closing fence, and a closing fence with trailing text (`` ``` x ``), which stays code.
- An unclosed fence, and an empty fence.
- An indented closing fence.
- An indented opening fence, which is a code block.
- A backtick in the info string, which is not a fence.
- CRLF line endings after the closing fence.
- A fence inside a blockquote, and a fence inside a list.

I did not run the lint or type checks, since I changed no source files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
