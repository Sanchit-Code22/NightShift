# Report: case-037

Run: case-037-20261223094407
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
Fixed. The repro prints PASS and exits 0, and the spec tests (1971 pass, 0 fail) still pass. I didn't read the unit-test output (the `grep` for its summary printed nothing), so unit tests are unconfirmed.

**Cause:** the closing part of the `fences` regex in `src/rules.ts` was `\1[~`]*`. After the opening fence it accepted any mix of backticks and tildes, so a line like ```` ```~~~ ```` closed a backtick fence. Likewise `~~~```` ` closed a tilde fence.

**Fix:** after the opening fence, the closing fence may now only be extra characters of the same kind. I changed the closing part to `\1(?:(?<=`)`*|(?<=~)~*)`, which uses lookbehind to match only the same fence character.

The lookbehind needs engine support (Safari 16.4 or later). Nothing in the repo told me whether that is acceptable for `marked`'s browser targets.

The fix is in and verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0, so the spec and unit suites pass. The repro (`node .crew/repro.mjs`) also printed PASS and exited 0 earlier, after the same change.

**Fix:** the closing fence can now only be extra characters of the same kind as the opening one. I did this with a lookbehind, so it needs an engine that supports lookbehind (Safari 16.4 or later). Nothing in the repo told me whether that is acceptable for `marked`'s browser targets.

## Fix
Branch crew/case-037-20261223094407, commit d4d46865b29352244aac49d1118a065a6d6e9f32.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran the original input plus 15 new inputs from `.crew/probe/a.mjs`. The original input now gives exactly the expected output.

The new inputs all came out as CommonMark specifies:
- Info-string lines and ones followed by trailing text (` ``` x`, ` ```js`, `` ```b ``, `` ```x ``) stay as code and don't close the fence.
- A closing fence with trailing spaces does close the block.
- A tilde fence doesn't close a backtick fence, and a backtick fence doesn't close a tilde fence.
- A longer closing fence closes the block. A shorter one doesn't.
- Fences indented three spaces work. Four spaces or a tab doesn't close the fence.
- Fences inside blockquotes and list items behave the same way.
- Empty fences and fences left unclosed at end of input work.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
