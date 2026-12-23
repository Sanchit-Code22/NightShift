# Report: case-037

Run: case-037-20261222190002
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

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
The bug is fixed. `.crew/repro.mjs` now passes, and `npm run test:specs` and `npm run test:unit` pass too. The last lines of the specs output show 1971 passing and 0 failing, but that output doesn't say which of the two runs it came from. I didn't run lint, type checks or the other suites.

**Cause:** The closing-fence part of the `fences` regex in `src/rules.ts` was `\1[~`]*`. After the opening fence it allowed any mix of backticks and tildes. So a line like ```` ```~~~ ```` closed a backtick fence, and `~~~```` closed a tilde fence. That broke the code block early.

**Fix:** A closing fence may now only extend with the same character as the opening one. The new part is `\1(?:(?<=`)`*|(?<=~)~*)`. It uses a lookbehind on the last character of the opening fence. It adds no capture groups, so the tokenizer's `cap[1]`, `cap[2]` and `cap[3]` are unchanged.

The fix is verified. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one unpiped command, and it exited 0. The earlier run already showed `.crew/repro.mjs` passing, and I didn't re-run it.

I haven't run lint, `test:types` or the other suites.

## Fix
Branch crew/case-037-20261222190002, commit d05c0a6495a89b1cdcc8b8b2769a50c01301dcf7.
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
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: error: non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permission-mode auto-approve-ask allows each request once without saving rules, and a matching Per

## Tirion permissions
- second-opinion (run 2): mode fail-on-ask, 0 approved automatically, 2 denied

## Limits
Tirion runs: 2. Active time: 54 s.
