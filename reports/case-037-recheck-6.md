# Report: case-037

Run: case-037-20261223140053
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
expected: "<pre><code>code\n```~~~\nstill code\n</code></pre>\n\n<pre><code>code\n~~~```\nstill code\n</code></pre>\n\n<pre><code>code\n</code></pre>\n\n<p>after</p>\n"
actual:   "<pre><code>code\n</code></pre>\n<p>still code</p>\n<pre><code>\n~~~\ncode\n~~~```\nstill code\n~~~\n</code></pre>\n<p>code</p>\n<pre><code>\nafter\n</code></pre>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 23b9d0137f; older ones cannot be built).

## Cause
**Cause:** In `src/rules.ts`, the `fences` regex let a closing fence be the opening fence followed by any run of `~` or `` ` `` characters (`\1[~`]*`). A backtick fence was therefore closed early by a line like ```` ```~~~ ````. The same happened to a tilde fence closed by `~~~```` ``` ````.

**Fix:** The closing fence may now only extend with the same character the fence started with. I changed `[~`]*` to `(?:(?<=`)`*|(?<=~)~*)`.

**Checks:** `.crew/repro.mjs` exits 0 after `npm run build:esbuild`. The spec suite (1971 tests) and the unit tests (227) all pass. I didn't run lint or the type checks.

## Fix
Branch crew/case-037-20261223140053, commit 7eff1b44a42c3251cfb14bdfed69cdfaeb555d65.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index aa23c9b4..dfbc45a4 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -118,7 +118,7 @@ export const other = {
 
 const newline = /^(?:[ \t]*(?:\n|$))+/;
 const blockCode = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
-const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/;
+const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1(?:(?<=`)`*|(?<=~)~*) *(?=\n|$)|$)/;
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. It changes the closing-fence part of the `fences` regex in `src/rules.ts` so that a closing fence only extends with the same character it opened with. The original input now gives the expected three `<pre><code>` blocks followed by `<p>after</p>`.

I built with `npm run build:esbuild` and ran about 20 new inputs through scripts in `.crew/probe/`. All of these gave correct output:
- A longer backtick fence enclosing a shorter one.
- A closing fence followed by an info string (` ``` x `), which stays code.
- Trailing spaces after the closing fence.
- A longer `~` closer.
- A shorter `~~` line inside a `~~~` block.
- Mixed `` ` `` and `~` fences, in both directions.
- Backticks in a backtick info string, which is treated as a paragraph per CommonMark.
- A `~` info string containing a backtick.
- Indented and unclosed fences.
- Fences inside lists and blockquotes.
- CRLF line endings.
- Fences directly after a paragraph and after a table.
- Empty fenced blocks.

One oddity: a fence containing only a single blank line renders as `<pre><code></code></pre>`, where CommonMark gives a newline inside. This comes from the existing code, not from the fix, since the change only touches the closing-fence part of the regex. The case that matters here, a code block with no content, is also the case where the fix could have changed behaviour.

The new regex uses a lookbehind (`(?<=`)`). That is a compatibility risk on very old Safari, not an output bug.

I changed no files apart from my scripts in `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
