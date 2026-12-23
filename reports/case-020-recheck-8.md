# Report: case-020

Run: case-020-20261223164009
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
The task-list bug is fixed. The repro prints PASS and exits 0, and the existing spec tests (2025) and unit tests (251) all pass. I did not run the lint, type or recheck scripts.

**Cause:** In `src/Tokenizer.ts`, the second pass over list items strips the `[ ]` or `[x]` marker from each task item's inline source. It found that source by scanning the lexer's inline queue backwards for the last entry that looked like a task. That entry was often not the current item's. An item such as `> [ ] d` or `[x] g` could get its text stripped, and the real task item kept its `[ ] ` marker.

**Fix:** The scan now picks the inline-queue entry whose `tokens` array is the same object as the item's own paragraph or text token. Each item strips only its own marker.

I re-ran the build, spec tests, unit tests and the repro as one chained command. It exited 0, so the fix holds.

## Fix
Branch crew/case-020-20261223164009, commit 59ad697695147cc2f3f60d76b994e51f1dbb6fb5.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..b253a407 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -623,7 +623,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
           itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
           for (let i = this.lexer.inlineQueue.length - 1; i >= 0; i--) {
-            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[i].src)) {
+            if (this.lexer.inlineQueue[i].tokens === itemToken.tokens) {
               this.lexer.inlineQueue[i].src = this.lexer.inlineQueue[i].src.replace(this.rules.other.listReplaceTask, '');
               break;
             }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 16 inputs through `new Marked({silent:true})`, saved as `.crew/probe/a.mjs`. I also ran them with `gfm:false`.

- **Reported input:** the output matches the expected HTML exactly. Only the first paragraph of each item gets a checkbox, `[ ] b`, `[ ] d` and `[x] g` stay as literal text, and the nested list is correct.
- **Tight task lists:** `- [ ] a` / `- [x] b` still render with checkboxes and no `<p>`.
- **Loose task lists:** a blank line between items, an ordered list (`1. [ ] a`), nested task lists with a later `[ ] c` paragraph, `[X]`, and a tab after `[x]` all gave the right output.
- **Not a task:** `- [ ]` with no text, `[ ]a`, and `- a` followed by `[ ] b` render as plain text with no checkbox, which is correct.
- **Other cases:** `- [ ] [ ] a` keeps the second `[ ]` as text. A task item that begins with a code fence gave odd-looking output, but it looks like normal fence handling and not a regression.
- **`gfm:false`:** nothing is converted to a checkbox.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
