# Report: case-037

Run: case-037-20261223083324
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
Fixed. The repro passes, and the spec tests (1971 pass, 0 fail) and unit tests all pass.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` was `\1[~`]*`. After repeating the opening fence, it accepted any run of backticks or tildes. A ``` block could therefore be closed by `~~~`, and a ~~~ block by backticks. That produced the wrong block splits in your input.

**Fix:** the closing fence now has to use the same character as the opening one: `\1(?:(?<=`)`*|(?<=~)~*)`. It can still be longer than the opening fence, and the rest of the regex is unchanged.

I didn't run lint, type checks or the recheck regex scan.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own and it exited 0. The earlier run of `node .crew/repro.mjs` had printed "PASS: output is as expected".

## Fix
Branch crew/case-037-20261223083324, commit 0d926f9b8bbedceec617aea522bc50adaa86215e.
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

The fix holds on the reported input and on every new edge case I tried. I built with `npm run build:esbuild` and ran the probes in `.crew/probe/a.mjs`.

- **Reported input:** the output matches the expected HTML exactly, with three `<pre><code>` blocks and `<p>after</p>`.
- **Closing fence rules:**
  - A closing fence with trailing spaces closes the block.
  - A longer closing fence closes the block.
  - A closing fence followed by text stays inside the code.
  - A closing fence indented four spaces stays inside the code.
- **Other fence cases:**
  - A longer opening fence is not closed by a shorter one.
  - A backtick fence whose info string contains a backtick falls back to a paragraph, as CommonMark says.
  - A tilde fence with a backtick in the info string is accepted as code.
  - Unclosed fences run to the end of the input.
  - A fence can interrupt a paragraph.
  - Fences work inside blockquotes and list items.
  - A fence closed by a longer fence of the other character (` ```~~~ `) works inside a list item.
- **One minor oddity:** a closing fence followed by a tab (``` ```\t ```) is treated as code content, not as a close. CommonMark allows trailing spaces or tabs there. The regex only allows spaces (` *`). I did not check whether this behaved the same before the fix, and it isn't related to the reported bug.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
