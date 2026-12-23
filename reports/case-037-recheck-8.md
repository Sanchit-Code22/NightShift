# Report: case-037

Run: case-037-20261223170414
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
Fixed. The repro now passes, and all 1971 spec tests and the unit tests pass. I didn't run lint or the type check.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` was `\1[~`]*`. After a closing fence of the right length, it accepted any mix of backticks and tildes. So ```` ``` ```` closed on a line like ```` ```~~~ ````, and `~~~` closed on `~~~```` ```` `. That ended the code blocks early.

**Fix:** after `\1`, the regex now allows only more of the same character, using lookbehinds:

```
(?:(?<=`)`*|(?<=~)~*)
```

I didn't run `npm run test:recheck` on the changed regex. The lookbehinds are the only new part, and I haven't benchmarked them.

The fix works. `npm run build:esbuild && npm run test:specs && npm run test:unit` now runs on its own and exits 0, and the repro passed earlier in the session.

A closing code fence now has to use the same character as the opening one. Before, `` ``` `` could close on a line like `` ```~~~ ``, and `~~~` could close on `` ~~~``` ``. The change is one line in the `fences` regex in `src/rules.ts`. After the matching fence, it allows only more of that same character.

I haven't run lint, the type check or `npm run test:recheck` on the changed regex.

## Fix
Branch crew/case-037-20261223170414, commit 79ec293d18c643e70da1713059702116fbe22c0a.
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

The fix holds. I couldn't find an input that gives a wrong output.

I built with `npm run build:esbuild` and ran 25 inputs from `.crew/probe/a.mjs`.

- **Reported input:** it now gives the expected three `<pre><code>` blocks and `<p>after</p>`. The trailing "```" in the task text is a lone unclosed fence, so it also renders an empty `<pre><code></code></pre>`. I read that as the task's code-block wrapper, not part of the input.
- **Mixed fence characters:** a ```` ``` ```` fence containing `~~~` lines, and a `~~~` fence containing ```` ``` ```` lines, both stay open until the matching closer.
- **Closing runs:** a longer run of the same character closes the fence (`~~~~` closes `~~~`, `` ````` `` closes ```` ``` ````). A shorter run (`~~` against `~~~`) doesn't close it.
- **Closers with trailing text:** ```` ``` x ```` and `~~~ x` don't close.
- **Unchanged behavior:** info strings, a backtick in a backtick info string, fences inside lists and blockquotes, fences interrupting a paragraph, a fence indented 0–3 spaces, and a fence indented 4 spaces inside a block (kept as content) all behaved as expected.

One oddity: a closing fence followed by a tab (```` ```\t ````) isn't recognised as closing. CommonMark allows that, but `fences` already used `" *"` (spaces only) before this change, so it isn't a regression.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
