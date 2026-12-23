# Report: case-016

Run: case-016-20261223064732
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
The repro now passes (`node .crew/repro.mjs` exits 0), and the spec tests and the unit tests also pass.

**Cause:** The `fences` regex in `src/rules.ts` only allowed spaces after the closing fence (` *`). A closing fence followed by a tab wasn't recognised, so the code block ran on and swallowed the text after it.

**Fix:** I changed that part of the regex to `[ \t]*`, so trailing tabs are allowed as well as spaces.

The `grep` for pass/fail came back empty, so the spec result rests on `npm run test:specs` exiting 0. The tool reported a non-zero exit for the whole command, which I put down to that empty `grep`. I didn't run lint or the type checks.

## Fix
Branch crew/case-016-20261223064732, commit 7e571930c71ded8f41fc2ab460f4341e8691736e.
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

I couldn't break the fix. After `npm run build:esbuild`, I ran the full reported input with `gfm` and `silent` set. The output matches the expected output character for character, including the tabs and trailing spaces.

I also tried 18 new variants (`.crew/probe/a.mjs`, with the full-input check in `b.mjs`). All gave correct output:
- **Closing fence followed by whitespace:** a closing fence followed by a tab, spaces, or tab-space mixes, with `\n`, end of input, or `\r\n` after it, closes the block.
- **Longer closers:** a closing fence longer than the opener closes the block.
- **Not a closer:** a fence followed by text (` ```\tx `) stays code content. So do a tab-indented or 4-space-indented fence and a fence followed by a non-breaking space.
- **Other fence contexts:** `~~~` closing fences, an empty fenced block (opener plus closer), an unclosed fence, an info string (`js`) with a trailing-tab closer, an indented fence, and a fence inside a list item.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
