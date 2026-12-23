# Report: case-037

Run: case-037-20261223153413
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
Repro passes (exit 0) and the spec tests pass (1971 of 1971). The unit test command printed nothing I could read, so I haven't confirmed that suite. The shell wrapper reported exit 1 for the whole command, which I couldn't attribute to a failing step. The only sandbox refusal it logged was a macOS app-launch lookup.

**Cause:** the `fences` regex in `src/rules.ts` let a closing fence be followed by any mix of backticks and tildes (`\1[~`]*`). A line like ```` ```~~~ ```` therefore closed a ```` ``` ```` block early, and a later `~~~```` closed a `~~~` block the same way.

**Fix:** after the closing fence, only the same fence character may follow. I changed `[~`]*` to `(?:(?<=`)`*|(?<=~)~*)`. It still allows extra fence characters of the same kind and trailing spaces.

The bug is fixed. The closing-fence check in `src/rules.ts` now accepts only the same fence character as the opening fence. Before this, ```` ```~~~ ```` ended a ```` ``` ```` block early, and `~~~```` ended a `~~~` block.

I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command, and it exited 0. That covers the spec and unit suites, so the unit tests are now confirmed. `node .crew/repro.mjs` passed earlier (exit 0) and I didn't rerun it after this last command. I didn't run `npm run test:recheck` on the changed regex.

## Fix
Branch crew/case-037-20261223153413, commit 48dd77451e8ee2e8b5be8e0807eb84704eec2776.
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

The fix held against every input I tried. I built with `npm run build:esbuild` and ran 25 inputs from `.crew/probe/a.mjs`.

- **Reported input:** it now produces exactly the expected output.
- **Closing fences:**
  - A closing fence with trailing text, such as ` ```~~~ ` or ` ``` x `, is treated as content.
  - A closing fence indented 4 spaces is content.
  - A longer closing fence, such as ` ````` ` closing ` ``` `, closes correctly.
  - A shorter closing fence, such as ` ``` ` inside ` ```` `, stays content.
- **Other fence cases:** I also checked mixed `~~~` and backtick fences, unclosed and empty fences, CRLF line endings, and fences inside blockquotes and lists. I saw no wrong output in any of them.
- **Info strings:** a backtick in a backtick fence's info string, such as ` ```a`b `, is not treated as a fence. A tilde fence accepts it, as CommonMark specifies.

I only checked outputs by reading them. I did not run the test suite.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
