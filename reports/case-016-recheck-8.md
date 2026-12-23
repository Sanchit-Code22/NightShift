# Report: case-016

Run: case-016-20261223163414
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
The bug was in the closing-fence pattern for fenced code blocks, in `src/rules.ts` (the `fences` regex). It allowed only spaces after the closing fence (` *`). A closing fence followed by a tab was never recognized, so the code block ran on to the end of the document.

I changed ` *` to `[ \t]*` so tabs are allowed after the closing fence.

After rebuilding, `.crew/repro.mjs` passes and exits 0. The spec tests exit 0, and the unit tests pass (2039 of 2039). I ran only those suites, not lint, types or the full `npm test`.

## Fix
Branch crew/case-016-20261223163414, commit a0024f9c5427a2d6dcb122236c34594f24fec882.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 26 new inputs through `new Marked({gfm:true,silent:true}).parse()`, using `.crew/probe/a.mjs`. Every output matched CommonMark behaviour for closing fences. The spec suite passed. All 2039 unit tests passed too.

- **Trailing whitespace on the closing fence:** a tab, spaces, or both after the closing fence is accepted for backtick and tilde fences, for longer closers, and with CRLF line endings. This also held at end of input and with blank lines after the fence.
- **Fences that should not close:** a fence followed by text (` ```\tx `) and a tilde line inside a backtick fence both stay as content. So does a fence indented four or more spaces.
- **Empty and blank-line content:** an empty fence followed by a closer with a tab gives `<pre><code></code></pre>`, and blank-line content is kept (`\n`, `\n\n`).
- **Containers:** blockquote and list-item fences with a tab after the closer close correctly, and a following item (`2. x`) is parsed.
- **Back-to-back fences and unclosed fences:** these behave correctly.
- **Non-breaking space:** a non-breaking space after the closer doesn't close the fence, which matches the spec.

One difference I did not count as a break: in `- ```\n  a\n  ```\t\n  b`, the `b` stays inside the `<li>` and is not wrapped in `<p>`. I only ran the variant without a blank line before `b`, which is a tight list, so this is the expected rendering. I did not run your exact list case, which has a blank line before `b`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
