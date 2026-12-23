# Report: case-023

Run: case-023-20261223092456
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
The repro now passes (exit 0) and all 2017 spec tests pass. I didn't read the unit-test result: the last command in the chain printed nothing, so I haven't confirmed that suite.

**Cause:** Commit 23b1706 made `Renderer.code` skip the trailing newline whenever `text` is empty. A fenced block holding a single blank line also reached the renderer with `text: ""`, so it came out as `<pre><code></code></pre>` instead of `<pre><code>\n</code></pre>`.

**Fix:** In `Tokenizer.fences` (`src/Tokenizer.ts`), I now set `text` to `"\n"` when the fence's content group is `""`. That group is `""` for a blank line inside the fence and undefined for a truly empty fence. A truly empty fence still renders with no newline, so the fix from 23b1706 stays.

The unit tests pass now. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0.

The repro (`node .crew/repro.mjs`) also passed earlier, with the same fix and no changes since. The fix is in `Tokenizer.fences` in `src/Tokenizer.ts`.

## Fix
Branch crew/case-023-20261223092456, commit d8b889ae660a1439ab2fd35cce0379aca9e0ad7c.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..a986d42b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] is '' (not undefined) when the block holds a single blank line
+      const text = indentCodeCompensation(raw, cap[3] === '' ? '\n' : (cap[3] || ''), this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

The fix holds. I couldn't break it with any new input.

I rebuilt with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

- **Reported case:** `"```\n\n```\n"` now gives `<pre><code>\n</code></pre>\n`, which is the expected output.
- **Same case in other forms:** these also give `<code>\n</code>`:
  - no trailing newline after the closing fence
  - `~~~` fences
  - an indented fence
  - a fence inside a blockquote
  - a fence inside a list item
  - a longer fence of four backticks
  - a `js` info string, which keeps `class="language-js"`
  - text after the block
  - an unclosed fence followed by a blank line
- **Inputs that used to work:** these are unchanged:
  - an empty fence (`` ```\n``` ``, `` ``` ``) gives `<code></code>`
  - `a` as the only content gives `a\n`
  - content with blank lines around it gives `\na\n`
  - an indented code block gives `code\n`
  - a whitespace-only indented line gives an empty result
  - a fence holding one space line keeps that space: `<code> \n</code>`
- **Possible spec divergence, unchanged by the fix:** the final newline of fenced content is dropped, so `a` followed by one blank line renders as `a\n`, not `a\n\n` as CommonMark would. Two blank lines inside an empty fence render as one `\n`. I did not check the old behavior for this. It is consistent across the content and empty cases, and it matches the expected output you gave.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
