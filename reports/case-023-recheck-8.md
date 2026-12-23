# Report: case-023

Run: case-023-20261223164333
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
Fixed: `node .crew/repro.mjs` now passes, along with the spec tests (2017) and the unit tests (244).

**Cause:** Commit 23b1706 made `Renderer.code` skip the trailing newline whenever `text` is empty. The fences regex gives an empty `text` both for a truly empty block (` ```\n``` `) and for a block holding one blank line (` ```\n\n``` `). The blank-line block lost its required `\n`.

**Fix:** In `src/Tokenizer.ts` (`fences`), when the text is empty but the raw fence has a blank line between the markers, I set `text = '\n'`. The renderer then emits `<pre><code>\n</code></pre>` for that case. Truly empty blocks still render as `<pre><code></code></pre>`, so the commit's intended behavior is kept.

I didn't run lint or the type tests.

## Fix
Branch crew/case-023-20261223164333, commit 64912d21d55152cf8bbb588f34ac76583b686753.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..f6246301 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      let text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // A fenced block holding only a blank line is not empty: keep its newline
+      if (!text && raw.indexOf('\n') !== -1 && raw.split('\n', 2)[1].trim() === '' && raw.split('\n').length > 2) {
+        text = '\n';
+      }
 
       return {
         type: 'code',

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input but not every similar one. A fenced block holding two or more blank lines still comes out wrong.

I built with `npm run build:esbuild` and ran `.crew/probe/a.mjs` under both `{renderExact:true,silent:true}` and default options.

**What holds:**
- The reported input (`` ``` ``, a blank line, `` ``` ``) now gives `<pre><code>\n</code></pre>\n`, with or without a trailing newline.
- The same output comes back for `~~~` fences, indented fences, `` ```js `` (class kept), and fences inside a blockquote or list item.
- A whitespace-only line (`` ``` ``, a line of one space, `` ``` ``) keeps its space: `<pre><code> \n</code></pre>`.
- An empty fence (`` ```\n``` ``) and an unclosed fence still give `<pre><code></code></pre>`, which is correct.

**What breaks:**
- A fence containing two blank lines (`"```\n\n\n```\n"`) gives `<pre><code>\n</code></pre>`. CommonMark expects `<pre><code>\n\n</code></pre>`.
- Three blank lines give two newlines, so the count is always one short.
- A fence with blank lines around content (`"```\n\na\n\n```\n"`) gives `\na\n`. CommonMark expects `\na\n\n`, so the trailing blank line is lost.

The fix in `src/Tokenizer.ts` `fences()` only forces `text='\n'` when the trimmed text is empty. It doesn't change how trailing blank lines are trimmed, so the same cause remains for the multi-blank-line and trailing-blank cases.

Some of these inputs may have been wrong before the fix. I didn't test the old build.

VERDICT: BROKEN — `"```\n\n\n```\n"` (gives `\n`, expected `\n\n`) and `"```\n\na\n\n```\n"` (gives `\na\n`, expected `\na\n\n`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
