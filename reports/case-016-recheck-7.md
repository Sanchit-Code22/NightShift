# Report: case-016

Run: case-016-20261223150141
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
The repro now passes, and the spec tests (2039) and unit tests also pass. The last shell call reported exit code 1 on the combined spec and unit command, though I can't tie that to a test failure. Its own validation lines say both `npm run test:specs` and `npm run test:unit` exited 0. The only sandbox refusal was a macOS `launchservicesd` lookup.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` allowed only trailing spaces (` *`). A closing fence followed by a tab, like `` ```\t ``, wasn't recognised as a closing fence. The code block then ran on to the end of the document and swallowed everything after it.

**Fix:** I changed ` *` to `[ \t]*` after the closing fence, so trailing spaces and tabs both count. This is a one-line change on line 130 of `src/rules.ts`.

## Fix
Branch crew/case-016-20261223150141, commit 4933e50b0ca03c62f9852154d2c95994851bd745.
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

I couldn't break the fix. Your full input produces exactly the expected output, character for character, with options `{renderExact:true, gfm:true, silent:true}`.

I also ran 18 new variants, and each output was correct:
- **Closing fence followed by trailing whitespace:** a tab, space-then-tab, and a longer closing fence with a tab all close the fence.
- **Closing fence with extra text:** ```` ```x ````, `~~~x`, and a closing fence that is too short or indented 4 spaces stay inside the code block.
- **Mixed fences:** a different fence character does not close the block.
- **Unclosed or empty fences:** these still render as code blocks.
- **Line endings and trailing tab:** CRLF line endings work, and so does a trailing tab at end of input.
- **Nested and info-string cases:** a fence in a list item and a fence with a backtick in the info string behave as before.

One check was not done. I meant to compare against the original code, but `git stash` found nothing to stash. So the fix was already committed, and I didn't compare against the pre-fix build.

My probe scripts are in `.crew/probe/` (`a.mjs`, `b.mjs`). Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 46 s.
