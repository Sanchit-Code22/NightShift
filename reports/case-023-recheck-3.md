# Report: case-023

Run: case-023-20261223081149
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
Fixed: the repro now prints PASS, and the spec suite (2017 tests) and unit tests (244) all pass. I didn't run lint or type checks.

**Cause:** The earlier commit made `Renderer.code` skip the trailing newline when the token text is empty. The tokenizer gives the same empty text for a fence with no content lines and for a fence with one blank line. So the blank-line case (`` ```\n\n``` ``) lost its `\n`.

**Fix:** In `Tokenizer.fences` (`src/Tokenizer.ts`), I set the token text to `"\n"` when the fence content is an empty string, which is the one-blank-line case. A fence with no content lines still gives empty text, so it still renders `<pre><code></code></pre>`.

This changes the token text for that case from `""` to `"\n"`. Nothing in the existing tests depends on the old value.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, the spec tests and the unit tests all pass with the fix. The repro printed PASS earlier, and I didn't re-run it separately.

The fix is the same as before: in `Tokenizer.fences` (`src/Tokenizer.ts`), a fence containing one blank line now gets token text `"\n"`. A fence with no content lines keeps empty text.

## Fix
Branch crew/case-023-20261223081149, commit debb4553c066114e4f09c4b6bf555b15277a1976.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 400a1b91..25139274 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -185,7 +185,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     const cap = this.rules.block.fences.exec(src);
     if (cap) {
       const raw = cap[0];
-      const text = indentCodeCompensation(raw, cap[3] || '', this.rules);
+      // cap[3] is undefined for a fence with no content lines and '' for one blank line
+      const text = cap[3] === '' ? '\n' : indentCodeCompensation(raw, cap[3] || '', this.rules);
 
       return {
         type: 'code',

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported case and every variant I tried. The one wrong output I found is older than the fix.

I built with `npm run build:esbuild` and ran the probes in `.crew/probe/a.mjs` and `b.mjs`.

- **Reported input:** a fence containing one blank line now gives `<pre><code>\n</code></pre>\n`, as expected.
- **Fence variants that still work:**
  - Fences with a `js` language tag, `~~~` fences, and fences indented by two spaces.
  - Fences inside a list item or a blockquote.
  - Fences with no closing fence, or no trailing newline.
  - A blank line followed by content.
  - Fences containing spaces or tabs.
  - Several fences in a row.
- **Empty fences:** these still give `<pre><code></code></pre>`, so the fix did not add a newline to them. That includes empty fences inside a list or a blockquote.
- **Other options:** `gfm:false` gives the same results as the default. `pedantic:true` doesn't parse these as fenced code at all, which is unchanged.

**Pre-existing divergence:** a fence with two or more blank lines drops one newline compared with CommonMark.

- `` ```\n\n\n``` `` gives `\n`, where CommonMark gives `\n\n`.
- `` ```\n\n\n\n``` `` gives `\n\n`, where CommonMark gives `\n\n\n`.

I rebuilt `src` from `HEAD~1` and got the same output for these inputs, so this isn't a regression. It is also outside the reported case.

I restored the fixed `src` and rebuilt `lib` afterwards. I changed nothing except the scripts under `.crew/probe/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
