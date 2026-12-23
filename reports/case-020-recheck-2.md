# Report: case-020

Run: case-020-20261223065321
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
The bug is fixed. `node .crew/repro.mjs` now prints PASS and exits 0, and the spec tests (2025) and unit tests (251) all pass. I didn't run lint or the type check.

**Cause:** In `Tokenizer.list`, the second pass strips the `[ ]`/`[x]` marker from each task item. To keep the queued inline source in step, it searched `lexer.inlineQueue` backwards for the last entry that looked like a task (`listIsTask`). Nested content, such as a `[ ] b` paragraph, a `> [ ] d` blockquote or a `[x] g` paragraph, is queued after the item's own text. The search matched those entries instead. That stripped the wrong text (`d` and `g` lost their markers). It also left the item's own marker in place (`[ ] a` and `[x] c` kept it).

**Fix:** In `src/Tokenizer.ts`, the search now matches the queue entry whose `tokens` array is the item's own first token (`entry.tokens === itemToken.tokens`), instead of matching on text.

The verification command now passes on its own. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0.

The fix is the one-line change in `src/Tokenizer.ts` described above. I haven't run lint or the type check.

## Fix
Branch crew/case-020-20261223065321, commit 722802f9e4abd3a90d082d8265d2c29f2b6903e4.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..e6c9d4df 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -623,7 +623,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
           itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
           for (let i = this.lexer.inlineQueue.length - 1; i >= 0; i--) {
-            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[i].src)) {
+            if (this.lexer.inlineQueue[i].tokens === (itemToken as Tokens.Paragraph | Tokens.Text).tokens) {
               this.lexer.inlineQueue[i].src = this.lexer.inlineQueue[i].src.replace(this.rules.other.listReplaceTask, '');
               break;
             }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The earlier `<p><code>` rendering of a fenced block in the probe output was an artifact of the output shaping, not the library.

I built with `npm run build:esbuild` and ran about 20 inputs through `new Marked(options).parse()` with `{silent:true}`. I also ran the first group with `gfm:false` and `pedantic:true`, but I did not read those results closely, because the tool output truncated about 250 lines.

- **Reported input:** the output matches the expected HTML exactly. Only the first task in a loose item becomes a checkbox, and the later `[ ] b`, `[ ] d` and `[x] g` stay as text.
- **Ordered lists:** `1. [ ] a` with a following `[x] b` paragraph works the same way.
- **Nested loose lists:** these also behave correctly, both with a nested ordered list under a task item and with a task item whose nested list is loose.
- **Tight task lists:** `- [ ] a` and `- [x] b` still render checkboxes, and `[X]` counts as checked.
- **Cases without a checkbox:** `- [ ]a`, `- [ ]` with nothing after it, and `- > [ ] q` stay plain text.
- **Double marker:** `- [ ] [ ] a` gives one checkbox followed by `[ ] a`.
- **Fenced code in a task item:** the `[ ] x` line stays as code and gets no checkbox.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 64 s.
