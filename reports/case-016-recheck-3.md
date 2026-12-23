# Report: case-016

Run: case-016-20261223080226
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
The bug was in the closing-fence part of the `fences` regex in `src/rules.ts`. It allowed only spaces (` *`) after the closing fence, so a fence followed by a tab never closed. The block ran on to the end of the document and swallowed the rest of the input.

I changed that part to `[ \t]*`, so trailing spaces and tabs are both accepted. Text after the fence, like ```` ```	x ````, is still treated as content, which the expected output requires.

After rebuilding, `node .crew/repro.mjs` prints PASS. The spec suite passed, and so did all 2039 unit tests. I didn't run lint, the type check or the recheck regex scan. `lib/` and the tests are untouched.

I fixed it by changing one character class in the closing-fence part of the `fences` regex in `src/rules.ts`. A closing fence followed by a tab never matched, because the regex allowed only spaces after it. The code block then ran to the end of the document and swallowed everything after it. The pattern now ends the fence with `[ \t]*(?=\n|$)` instead of ` *(?=\n|$)`.

Text after the fence, such as ```` ```	x ````, still counts as code content, as your expected output requires.

I re-ran the build, spec tests and unit tests as a single command, and it exited 0. Earlier, `node .crew/repro.mjs` printed PASS. I did not run lint, the type check or the recheck regex scan.

## Fix
Branch crew/case-016-20261223080226, commit c3a6848a1e2b88973e024507b1aae4a370854e44.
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

I couldn't break the fix.

I built with `npm run build:esbuild` and ran 23 probe inputs from `.crew/probe/p.mjs` with `{gfm:true, silent:true}`. The probes covered:
- Closing fences followed by a tab, a space, or a tab-space mix, for both backtick and tilde fences.
- Longer closing fences, and an empty fence.
- Fences at end of input, with CRLF line endings, and indented by 2 spaces.
- Fences inside a list item and inside a blockquote.
- Non-closing cases, which stayed code content: `\`\`\`x` and `~~~` inside a backtick fence, a vertical tab, a non-breaking space, 4-space and tab indentation, and a closing run that is too short.
- Backtick fences with a backtick in the info string.

Every output matched what CommonMark gives for that input. The spec tests ran with exit 0, and the unit tests passed 2039 of 2039.

I did not run the full expected-output document from the task as a single input; I tested each of its blocks as a separate probe instead.

One thing to check: `- \`\`\`\n  a\n  \`\`\`\t\n  b` renders `<li><pre>…</pre>\nb</li>` with no `<p>`. This is tight-list behavior, not a fence problem. The task's input has a blank line before `b`, which makes the list loose and gives `<p>b</p>`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 56 s.
