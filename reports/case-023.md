# Report: case-023

Run: case-023-20261222182905
Outcome: **solved** (fixed on attempt 1)
Confidence: **85 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<pre><code>\n</code></pre>\n"
actual:   "<pre><code></code></pre>\n"
```

## Time of death
Commit 23b1706a0e19e354d0dd0e82ba93fb73e11c6f5c ("fix: do not add a newline to an empty code block (#4073)"), verified: the test fails here and passes at its parent.

## Cause
The fix is in `src/Tokenizer.ts`. The repro passes, the spec and unit tests show no failures, and lint and typecheck are clean, so I'm writing the summary now.

**Cause:** Commit 23b1706a made `Renderer.code` skip the newline when `text` is empty. The tokenizer set `text` to `""` both for a fence with no content and for a fence holding one blank line, so the renderer couldn't tell them apart and dropped the blank line.

**Fix:** In `fences()`, when the content capture is `''` (one blank line), `text` is now `"\n"`. When there is no capture at all, it stays `""`. As a result:
- The blank-line block renders as `<pre><code>\n</code></pre>`.
- A truly empty block still renders as `<pre><code></code></pre>`.
- Code that reads tokens directly will now see `text: "\n"` for a one-blank-line block.

**Checks:**
- After `npm run build:esbuild`, `node .crew/repro.mjs` passes.
- Specs: 2017/2017 pass.
- Unit tests: 244/244 pass.
- ESLint on the changed file and `tsc --noEmit` are clean.

I didn't run the rest of `npm test` (the UMD, CJS and docs checks). I added no tests, because you asked me not to change test files.

**Noticed, not changed:** a fence with two blank lines still renders only one newline, though CommonMark would keep both. It's outside this bug.

## Fix
Branch crew/case-023-20261222182905, commit 938934e2b03b28f0f83a5b9bd2df46de3ef0c310.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..e3850879 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // An empty capture is a single blank line, unlike a missing one (no content).
+      const text = cap[3] === '' ? '\n' : indentCodeCompensation(raw, cap[3] || '', this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: BROKEN

The reported input now gives the correct output, but close variants are still wrong, so the fix only covers the case of exactly one blank line.

I used the bundled `commonmark` parser as the reference for expected output. All calls used `{"renderExact":true,"silent":true}`.

| Input | Actual `<code>` content | Expected |
|---|---|---|
| `"```\n\n\n```"` (two blank lines) | `"\n"` | `"\n\n"` |
| `"```\n\n\n\n```"` (three blank lines) | `"\n\n"` | `"\n\n\n"` |
| `"```\na\n\n```"` (trailing blank line) | `"a\n"` | `"a\n\n"` |
| `"```\na\n\n\n```"` | `"a\n\n"` | `"a\n\n\n"` |
| `"```\n\n\n"` (unclosed) | `"\n"` | `"\n\n"` |
| `"> ```\n> \n> \n> ```"` | `"\n"` | `"\n\n"` |
| `"  ```\n  \n  ```"` (indented fence, one blank line) | `""` | `"\n"` |

- **Not regressions:** these rows give the same output when I recreate the pre-fix behaviour with a tokenizer override. I did not build the parent commit.
- **Likely causes (from reading the code):**
  - `Renderer.code` strips one trailing newline from `text` before adding one back, so one trailing blank line is lost.
  - The indented-fence case has a non-empty capture (`"  "`). Indent compensation reduces it to `""`, which skips the new `cap[3] === ''` check.
- **What works:** the single blank line case with backtick or tilde fences, a language tag, CRLF, an unclosed fence, a blockquote and a list item. Truly empty blocks (` ```\n``` `) still render as empty, which matches `commonmark`.
- **Checks:** the build succeeded, `.crew/repro.mjs` passes, and the spec tests (2017) and unit tests (244) all pass.

My scripts are `.crew/probe/edge.mjs` and `.crew/probe/compare.mjs`. In `edge.mjs`, the "no content" `DIFF` line is a wrong expectation in my script, not a bug. The build also rewrote the git-ignored files in `lib/`.

VERDICT: BROKEN. Wrong output for `"```\n\n\n```"`, `"```\n\n\n\n```"`, `"```\na\n\n```"`, `"```\na\n\n\n```"`, `"```\n\n\n"`, `"> ```\n> \n> \n> ```"` and `"  ```\n  \n  ```"`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
