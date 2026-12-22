# Report: case-016

Run: case-016-20261222181410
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
I fixed the bug: a closing code fence followed by a tab now closes the block.

**Cause:** the `fences` regex in `src/rules.ts` only allowed spaces after the closing fence (` *`). With a trailing tab, as in ```` ```\t ````, the line wasn't recognised as a closing fence. The code block then ran on and swallowed the Markdown after it.

**Fix:** I changed ` *` to `[ \t]*`, as CommonMark allows both spaces and tabs there. It's a one-line change.

**Verification:** after `npm run build:esbuild`, `node .crew/repro.mjs` passes. The spec tests (2039) and unit tests (263) all pass, and ESLint is clean on `src/rules.ts`. I didn't run the type, UMD or CJS checks from the full `npm test`.

I didn't change any test files or commit anything.

## Fix
Branch crew/case-016-20261222181410, commit 3d0d691d0ddc68272a5e660e22332479232b836f.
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

I couldn't break the fix. It's a one-line change to the fence regex in `src/rules.ts`: the closing fence may now be followed by spaces or tabs (`[ \t]*`), not just spaces.

**What I checked** (after `npm run build:esbuild`):
- The repro script `.crew/repro.mjs` passes. It ignores whitespace between tags, so it is looser than your exact-match rule.
- `npm run test:specs` passes: 2039 of 2039.
- About 124,000 generated inputs with tabs after the closing fence, run against a rebuild of the pre-fix source. They covered quotes, lists, nesting, CRLF line endings and several option sets. With `gfm` on or off, no output that matched the `commonmark` library before the fix stopped matching it. That comparison ignores whitespace between tags.
- Hand-picked cases such as CRLF, back-to-back fences and empty or blank-line-only blocks now give the reference output, ignoring whitespace between tags.
- A very long run of trailing whitespace followed by `x` parsed in under 1 ms, so there is no sign of runaway backtracking.

**Differences that remain.** I don't count these against the fix:
- **Two or more trailing spaces or tabs, list inside a quote:** `> - ```\n>   a\n>   ``` \t\nb\n` puts `b` inside the blockquote, but `commonmark` puts it outside. Two trailing spaces did this too, and so does `> - # h \t\nb\n` with no fence at all, so it is a separate list or blockquote issue.
- **Lines that aren't valid closing fences:** some differ from `commonmark` in how tabs or indentation are kept, especially with tab-indented fences or wide list markers. In the examples I looked at, a single trailing space differed in a similar way.
- **`pedantic: true`:** this mode has no fenced blocks, so a trailing tab just passes through as inline text.

My scripts and a copy of the pre-fix build are in `.crew/probe/`. The build also rewrote the git-ignored files in `lib/`. I didn't edit any source or test files.

VERDICT: HOLDS

No further check is needed. The only file written after `npm run test:spec

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 97 s.
