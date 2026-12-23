# Report: case-037

Run: case-037-20261222221128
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
Fixed: the repro now passes and the spec suite is clean (1971 tests, 0 failures). I didn't capture the `test:unit` output, so unit tests are unconfirmed.

**Cause:** the `fences` regex in `src/rules.ts` allowed the closing fence to be followed by any mix of `~` and backticks (`\1[~`]*`). A line like "```~~~" or "~~~```" was wrongly accepted as a closing fence. That split the code blocks incorrectly.

**Fix:** after the opening fence text, the closing fence may now only repeat the same character as the opening fence. The pattern is `\1(?:(?<=`)`*|(?<=~)~*)`.

I didn't run lint or the type check.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the build, spec tests and unit tests all pass. The repro printed "PASS" in the earlier run. I didn't re-run `.crew/repro.mjs` on its own after this last build.

The cause and fix are as in my earlier answer, in the `fences` regex in `src/rules.ts`. A closing fence may now only repeat the opening fence's character, so "```~~~" and "~~~```" no longer close a block. I didn't run lint or the type check.

## Fix
Branch crew/case-037-20261222221128, commit fd66d61327148ffdbb5123a4eb223560ddaba628.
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

I couldn't break the fix. I ran 20 edge-case inputs under the default, `pedantic` and `gfm:false` options, and every output was correct. I also ran the spec suite, which passes (1971 of 1971).

- **Reported input:** the output now matches the expected HTML.
- **Closing fence length:** a longer closing fence (`~~~~` or `` ````` ``) closes the block. A shorter one (`~~`, `~~~` against a four-tilde opener) stays inside it.
- **Mixed characters:** a closing line like `` ```~~~ `` or `~~~``` `` is treated as code. So are `~~~`` ` and `` ```x ``.
- **Containers and indent:** fences inside lists and blockquotes work, and so does 3-space indentation. Four-space indentation is treated as an indented code block, not a fence.
- **Unterminated fences:** these run to the end of the input without error.
- **Backtick in the info string:** `` ```a`b `` is not treated as a fence opener, as before.

One oddity: a closing `~~~` followed by a tab (`~~~ \t`) is not recognised as a closer. The original regex had the same ` *` (spaces only) pattern, so the fix didn't introduce it.

The fix changes only the `fences` regex in `src/rules.ts`. It adds a `(?<=…)` lookbehind, and `src/rules.ts` already had three lookbehinds before it.

My probe script is `.crew/probe/a.mjs`. Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
