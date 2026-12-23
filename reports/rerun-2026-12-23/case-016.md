# Report: case-016

Run: case-016-20261222214400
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
**Cause:** In `src/rules.ts`, the `fences` regex's closing-fence pattern allowed only spaces after the fence (` *(?=\n|$)`). CommonMark also allows tabs there. A closing fence followed by a tab was never recognised as a closing fence, so the code block ran on to the end of the document.

**Fix:** I changed ` *` to `[ \t]*` in the closing-fence part of `fences`.

`.crew/repro.mjs` now prints PASS and exits 0, and `npm run test:specs` passes all 2039 tests. I didn't run the unit tests, lint or type checks.

The build and the spec suite pass. `npm run build:esbuild && npm run test:specs` ran on its own and exited 0. The earlier run of `node .crew/repro.mjs` printed PASS.

The cause and fix are as I described before. The closing-fence pattern in `src/rules.ts` now accepts tabs as well as spaces after the fence. I didn't run the unit tests, lint or type checks.

## Fix
Branch crew/case-016-20261222214400, commit 204fa41615dcd3a789335e87398ca9d36f536f28.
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

- **Reported input:** it now matches the expected output exactly (my probe printed `true`).
- **Variants I tried:**
  - Closing fences followed by a tab, or by mixed spaces and tabs.
  - `~~~` fences, and fences longer than the opener.
  - Indented fences, and an info string.
  - A fence inside a list item, after a paragraph, and after a table.
  - CRLF line endings.
- **Cases that must not close the fence:** a closing fence followed by text such as `x`, a nbsp, or a trailing space only (no tab) correctly stays unclosed. A fence indented four spaces correctly doesn't close.
- **Existing tests:** `npm run test:specs` passed all 2039 tests.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`. I changed no tracked files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 50 s.
