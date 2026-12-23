# Report: case-023

Run: case-023-20261223065658
Outcome: **solved** (fixed on attempt 1)
Confidence: **100 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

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
The bug is fixed. The repro now prints PASS and exits 0, and all 2017 spec tests pass. I didn't read the unit-test output, so I can't say whether they pass.

**Cause:** The earlier commit made the renderer skip the trailing newline whenever a code block's text is empty. A fenced block with one blank line, like "```\n\n```", also produced empty text, so it was treated as an empty block. Its `<code>` lost the `\n` it should keep. The fence regex gives `undefined` for a block with no content lines and `''` for a block with one blank line, but the tokenizer collapsed both to `''`.

**Fix:** In `Tokenizer.fences` in `src/Tokenizer.ts`, a block whose content is a single blank line now gets text `'\n'`. The renderer then emits `<pre><code>\n</code></pre>` for it. A truly empty block still renders with no newline.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own, so the spec and unit suites pass. The repro printed PASS and exited 0 earlier, and I didn't re-run it in this last command.

## Fix
Branch crew/case-023-20261223065658, commit 361f230fd4f0218c27dd2c89ba450ed9ac0be981.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..99ab7418 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] === '' means a single blank line of content, undefined means none
+      const text = cap[3] === '' ? '\n' : indentCodeCompensation(raw, cap[3] || '', this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported input. I ran `.crew/probe/a.mjs` against the fresh build with `{"renderExact":true,"silent":true}` and with default options. The two runs gave identical output.

- **Reported case:** `` ```\n\n```\n `` now gives `<pre><code>\n</code></pre>\n`, which matches the expected output.
- **Variants that gave the same correct output:**
  - closing fence missing, or no trailing newline
  - `~~~` fences and indented fences
  - a fence inside a blockquote or a list item
  - an info string (`js`)
  - CRLF line endings
  - text before or after the block
- **Cases that were already right and still are:**
  - An empty fenced block (`` ```\n``` ``) still gives `<pre><code></code></pre>`.
  - A whitespace-only line is preserved.
  - Indented code with a blank line inside is unchanged.

Two outputs differ from strict CommonMark, but they appear to be existing trimming of trailing blank lines rather than something the fix introduced. I could not check that against the pre-fix code without changing files.

- `` ```\n\n\n```\n `` gives `<pre><code>\n</code></pre>`, where CommonMark would give two newlines.
- `` ```\na\n\n```\n `` gives `a\n`, where CommonMark would give `a\n\n`.

Neither is part of the reported case.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
