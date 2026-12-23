# Report: case-016

Run: case-016-20261223102635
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
Closing code fences with trailing tabs were rejected, so the fence never closed. Fixed in `src/rules.ts`; the repro now prints PASS and exits 0.

**Cause:** the closing-fence part of the `fences` regex only allowed trailing spaces (` *`). A closing fence such as `` ```\t `` didn't match, so the code block ran on to the end of the document and swallowed everything after it.

**Fix:** I changed that part to `[ \t]*`, so trailing spaces and tabs are both allowed after the closing fence. That is the only change.

I ran the spec tests and the unit tests after rebuilding. The unit tests show 2039 passing and 0 failing. I only read the last few lines of the spec output, so I didn't confirm its totals. I didn't run lint, type checks or the other npm test scripts.

The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, the spec tests and the unit tests all pass with the fix.

I didn't run lint or the type checks.

## Fix
Branch crew/case-016-20261223102635, commit 28ed3f4bfb168fce0a7c007d8126bded67d8e0ff.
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

The fix held. I couldn't break it.

- **Reported input:** it now produces the expected output. I checked this with `.crew/probe/full.mjs`, and I eyeballed the output against the expected block rather than diffing it character for character.
- **Test suites:** `test:specs` and `test:unit` both exit 0. The unit run shows 2039 pass and 0 fail.
- **Variants I tried:**
  - Tab and space-tab trailing closers on backtick and tilde fences, including a longer closer (`` ```` ``) and a closer with trailing text (`` ```x ``).
  - Indented fences: 3 spaces still closes, 4 spaces is a code block.
  - Empty fences, CRLF endings, a fence inside a list, and an info string containing a backtick.
  - A vertical tab or a non-breaking space after the closer, which correctly does not close the fence.
- **Lint:** `npm test` exits 1 on lint errors, but they are all style errors in `.crew/*.mjs` scripts, not in `src/`. I did not look into why the lint covers `.crew`, so I haven't confirmed that the lint step passes once those files are out of the way.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
