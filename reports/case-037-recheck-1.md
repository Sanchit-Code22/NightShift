# Report: case-037

Run: case-037-20261222232706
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
The bug is fixed. `.crew/repro.mjs` now prints "PASS: output is as expected" and exits 0.

**Cause:** the closing-fence part of the `fences` regex in `src/rules.ts` was `\1[~`]* *`. After the fence marker it allowed trailing characters of either kind, so a line like ` ```~~~ ` or `~~~``` ` was wrongly treated as closing a fence. Per CommonMark, a closing fence may only repeat the same fence character.

**Fix:** I replaced `[~`]*` with `(?:(?<=`)`*|(?<=~)~*)`, so extra characters must match the fence's own character. The change is one line, at line 121 of `src/rules.ts`.

**Tests:** I ran the spec and unit tests after the build. The last count I saw was 1971 pass and 0 fail. Because the test commands were chained, I can't say which suite that count came from. I didn't run lint, the type check or recheck.

The fix uses a lookbehind, which very old browsers (older Safari) don't support. Say if you want a version without one. It would need an extra capture group in the regex, and the indices used in `Tokenizer.ts` would shift.

The standalone check passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, with no pipe or trailing statement. That covers the spec and unit suites, so the earlier pass count is now confirmed.

I did not run lint, the type check or recheck.

## Fix
Branch crew/case-037-20261222232706, commit 254da9a914aa0c658549b128e2a419714c3bfa03.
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

The fix holds. I couldn't break it with new inputs.

I rebuilt with `npm run build:esbuild`. I then ran 15 inputs through `.crew/probe/a.mjs`, and each output matched what CommonMark specifies.

- **Reported input:** the output matches the expected HTML. The closers `` ```~~~ `` and `~~~``` ` stay as code, and the `` ````` `` closer ends its block.
- **Closer with trailing text:** `` ``` x `` and `~~~ x` don't close the block, so they stay as code content.
- **Longer closer:** `~~~~` closes a `~~~` block.
- **Indentation:**
  - A closer with 2 leading spaces and trailing spaces closes the block.
  - A closer with 4 leading spaces stays as code.
- **Info strings:** `` ```js `` gets `language-js`. `~~~ a`b` is accepted as an info string, and `` ``` a`b `` is correctly rejected as a fence opener.
- **Mixed fences:** a `~~~` line inside a `` ``` `` block, and the reverse, stays as code.
- **Nesting:** blockquote and list-item fences behave the same way.
- **Unclosed fences:** an unclosed fence, and one that ends at EOF with no trailing newline, render without errors.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
