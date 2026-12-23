# Report: case-020

Run: case-020-20261223080828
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
expected: "<ul>\n<li><p><input disabled=\"\" type=\"checkbox\"> a</p>\n<p>[ ] b</p>\n</li>\n<li><p><input checked=\"\" disabled=\"\" type=\"checkbox\"> c</p>\n<blockquote>\n<p>[ ] d</p>\n</blockquote>\n</li>\n<li><p><input disabled=\"\" type=\"checkbox\"> e</p>\n<ul>\n<li><p>f</p>\n<p>[x] g</p>\n</li>\n</ul>\n</li>\n</ul>\n"
actual:   "<ul>\n<li><p><input disabled=\"\" type=\"checkbox\"> [ ] a</p>\n<p>[ ] b</p>\n</li>\n<li><p><input checked=\"\" disabled=\"\" type=\"checkbox\"> [x] c</p>\n<blockquote>\n<p>d</p>\n</blockquote>\n</li>\n<li><p><input disabled=\"\" type=\"checkbox\"> e</p>\n<ul>\n<li><p>f</p>\n<p>g</p>\n</li>\n</ul>\n</li>\n</ul>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 3fc6a44ed5; older ones cannot be built).

## Cause
**Cause:** When `Tokenizer.list` stripped the `[ ]`/`[x]` marker from a task item's pending inline text, it scanned `inlineQueue` backwards. It edited the last entry whose source looked like a task. That entry was often a later, nested block, such as `[ ] b` in a paragraph, a blockquote or a sub-list. So the item's own marker stayed in the output (`[ ] a`). The wrong block lost its text instead (`> [ ] d` became `d`, and `[x] g` became `g`).

**Fix:** In `src/Tokenizer.ts`, the loop now picks the queue entry whose `tokens` array is the item's first token's own `tokens` array. It no longer matches on the text.

**Checks:**
- `.crew/repro.mjs` passes.
- All 2025 spec tests pass.
- All 251 unit tests pass.

I didn't run `tsc`, lint or `npm run test:types`. `tsc --noEmit` was in my combined command, but its output didn't show a clear result.

## Fix
Branch crew/case-020-20261223080828, commit abe8417e65d08fa2a82e25f19a94e7dbcd412cd8.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..04a436a2 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -623,7 +623,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
           itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
           for (let i = this.lexer.inlineQueue.length - 1; i >= 0; i--) {
-            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[i].src)) {
+            if (this.lexer.inlineQueue[i].tokens === (itemToken as Tokens.Text | Tokens.Paragraph).tokens) {
               this.lexer.inlineQueue[i].src = this.lexer.inlineQueue[i].src.replace(this.rules.other.listReplaceTask, '');
               break;
             }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The one-line change in `src/Tokenizer.ts` now matches the inline-queue entry by its `tokens` reference instead of by testing the source text for a checkbox.

I built with `npm run build:esbuild` and ran 16 inputs through `new Marked({silent:true}).parse()` in `.crew/probe/a.mjs`. The output was correct for all of them:

- **Reported input:** the output matches the expected HTML exactly.
- **Plain task lists:** tight `[ ]` and `[x]` items still render checkboxes.
- **Ordered list:** `1. [x] a` followed by `[x] b` in a later paragraph keeps `[x] b` as literal text.
- **Non-task items:** `- a` followed by `[ ] b` is unchanged.
- **Nesting:**
  - A nested loose list with a checkbox item followed by `[ ] c` renders correctly.
  - A loose parent whose child is a tight task list renders correctly.
- **Other first blocks:**
  - A code fence containing `[ ] x` stays literal.
  - `[x]a`, a bare `[ ]`, `[ ]` followed by a second paragraph, and `[ ] ` with a trailing space are all left as text, not checkboxes.
  - A `[ ] # h` or `[ ] > q` heading or quote marker after the checkbox stays inline text.
- **Multi-line text:** the continuation line in `- [ ] a` / `  b` is preserved.

I changed no files apart from the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
