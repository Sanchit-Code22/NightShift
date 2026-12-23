# Report: case-037

Run: case-037-20261223071937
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
Fixed: `.crew/repro.mjs` now passes, and the spec (1971) and unit (227) tests all pass.

**Cause:** The closing-fence part of the `fences` regex in `src/rules.ts` was `\1[~`]*`. After repeating the opening fence, it allowed any mix of `~` and `` ` `` characters. So `` ```~~~ `` closed a `` ``` `` fence, and `~~~``` ` closed a `~~~` fence. A closing fence may only use the same character as the opener.

**Fix:** The closing part is now `(?:(?!`)\1~*|(?!~)\1`*)`. A `~` fence can only close with more `~`, and a `` ` `` fence only with more `` ` ``.

`npm run test:lint` still reports one error, and it is in `.crew/repro.mjs` (space before function parentheses), not in my change. The lint run with my change stashed gave the same error, so it was already there. I left it alone because it's a test file.

The combined check still fails, but only at `test:lint`, and not because of my change.

**What I did:** I changed the closing-fence part of the `fences` regex in `src/rules.ts`. A closing fence may now only use the same character as the opener. This was the cause of the bug: a `` ``` `` fence could be closed by `~~~`, and a `~~~` fence by `` ``` ``.

**What the checks show:**
- `npm run build:esbuild` succeeds.
- `node .crew/repro.mjs` prints PASS and exits 0.
- `npm run test:specs` passes all 1971 tests.
- `npm run test:unit` passes all 227 tests.
- `npm run test:lint` fails with one error: `.crew/repro.mjs` line 27, "Unexpected space before function parentheses" (`@stylistic/space-before-function-paren`). The lint run with my change stashed gave the same error, so it was already there.

The remaining lint error is in a test file, and I was told not to change test files. Fixing it would mean editing `.crew/repro.mjs` or excluding `.crew/` from the lint config, and that is your call.

## Fix
Branch crew/case-037-20261223071937, commit d4c3c351965331fe2c1451d4409848caac2fc763.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index aa23c9b4..989dd5c5 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -118,7 +118,7 @@ export const other = {
 
 const newline = /^(?:[ \t]*(?:\n|$))+/;
 const blockCode = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
-const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/;
+const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?!`)\1~*|(?!~)\1`*) *(?=\n|$)|$)/;
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After `npm run build:esbuild`, the reported input gives the expected HTML.

- **Reported input:** the output is three `<pre><code>` blocks, then `<p>after</p>`. The text in the first two blocks matches the expected output.
- **New inputs:** I probed about 19 cases in `.crew/probe/a.mjs`. All gave output I judged correct against CommonMark by reading it, with no reference parser run.
  - Closing fences: longer, shorter, mixed `` ` ``/`~`, with trailing text, with indentation, and left unclosed.
  - Info strings: backtick info strings containing a backtick.
  - Nesting: fences inside lists and blockquotes.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` both passed (unit: 1971 pass, 0 fail). The sandbox refused one macOS LaunchServices lookup during the run, but both commands exited 0.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 100 s.
