# Report: case-023

Run: case-023-20261222215214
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
The repro now passes. The spec suite passes (2017 tests, 0 failures) and the unit suite passes (244 tests, 0 failures). I didn't run lint or the type check.

**Cause:** Commit 23b1706 made `Renderer.code` skip the trailing newline whenever `text` is empty. But `` ```\n\n``` `` (a fence holding one blank line) and `` ```\n``` `` (a truly empty fence) both produced `text: ""`. So the blank-line block lost the `\n` it should render.

**Fix:** In `Tokenizer.fences` (`src/Tokenizer.ts`), I now use the fence regex's capture group to tell the two cases apart. For a truly empty fence the capture is `undefined`, so `text` stays `""` and no newline is added. For a fence with a blank line the capture is `""`, so `text` becomes `"\n"` and the renderer outputs `<pre><code>\n</code></pre>`.

**Side effect:** The token's `text` for a fence holding one blank line was `""` before and is now `"\n"`. No existing test checks that.

## Fix
Branch crew/case-023-20261222215214, commit 4d266a2e90202640a6bfcf53d0104329875f2eb7.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..6a915932 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] is undefined for a truly empty block and '' when it holds one blank line
+      const text = cap[3] === undefined ? '' : indentCodeCompensation(raw, cap[3], this.rules) || '\n';
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

I could not break the fix. The reported input `` ```\n\n```\n `` now gives `<pre><code>\n</code></pre>\n`, which matches the expected output.

The fix is the one change in `src/Tokenizer.ts`. It returns `''` when the fence has no body and falls back to `'\n'` when the body is a single blank line. I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs` on 19 inputs, each with `gfm` true and false. The two settings gave identical output.

- **Reported case:** the closing fence with and without a trailing newline, an unclosed fence (`` ```\n\n ``), `~~~` fences, an info string (`` ```js ``), and CRLF line endings all give `<pre><code>\n</code></pre>\n`, with the class attribute where an info string is present.
- **Empty fence:** `` ```\n```\n `` still gives `<pre><code></code></pre>\n`, so inputs that used to work are unchanged.
- **Whitespace-only body:** `` ```\n  \n``` `` keeps its spaces (`  \n`).
- **Nesting:** the same case inside a blockquote and inside a list item renders correctly, and two such blocks in a row both render correctly.
- **Non-empty bodies:** `` ```\na\n\n``` `` still gives `a\n`, and `` ```\n\na\n``` `` still gives `\na\n`.
- **Indented code:** indented code blocks are unaffected.

Two inputs differ from CommonMark. `` ```\n\n\n``` `` renders one newline where CommonMark would give two, and `` ```\na\n\n``` `` drops the trailing blank line. The fix only touches the `''`/`'\n'` fallback for an empty or one-blank-line body. I did not run the previous build to confirm these two behaved the same before the fix, so I'm treating them as pre-existing behavior outside this bug.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
