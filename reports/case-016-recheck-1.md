# Report: case-016

Run: case-016-20261222225829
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` only allowed trailing spaces (` *`). A closing fence followed by a tab, as in ```` ```<tab> ````, wasn't recognised. The code block then ran on to the end of the document and swallowed the rest of the input.

**Fix:** I changed ` *` to `[ \t]*` after the closing fence in that regex.

**Tests:** after rebuilding, the spec tests pass. The unit tests also pass (2039 pass, 0 fail). I didn't run lint or the type checks.

The bug is fixed, and the standalone check you asked for passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0.

The cause was in the `fences` regex in `src/rules.ts`. A closing fence followed by a tab wasn't recognised, so the code block ran on and swallowed the rest of the input. The fix lets the closing fence be followed by spaces or tabs (` *` became `[ \t]*`).

The repro script printed PASS in the earlier run. I didn't rerun it in this last check, and I didn't run lint or the type checks.

## Fix
Branch crew/case-016-20261222225829, commit 862b4cb8d984d4ea8e076f2d81425b4b63aec3b5.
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

I couldn't break the fix. After `npm run build:esbuild`, the full input from the task gives output that matches the expected output character for character. I ran it as `.crew/probe/b.mjs`.

I also tried 16 extra inputs in `.crew/probe/a.mjs`. Each gave sensible output:
- Closing fences followed by tabs or spaces, at end of input and before a following line.
- `\r\n` line endings.
- Closing fences indented by 3 spaces.
- A closing fence with trailing text (`~~~<tab>x`), which stays code content.
- A shorter closing fence inside a longer one, which stays code content.
- A tab-indented closing fence, which stays code content.
- An empty fenced block.
- A fenced block inside a list.
- Input that ends without a closing fence.

Two inputs were not treated as closing fences, which I take to be correct. Neither is covered by the expected output. A closing fence followed by a non-breaking space or a form feed stays inside the code block, because only spaces and tabs are allowed after a closing fence.

I changed nothing outside `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
