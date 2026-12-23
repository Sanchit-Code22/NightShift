# Report: case-020

Run: case-020-20261223150816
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
The bug is fixed. `.crew/repro.mjs` prints PASS and exits 0, and the existing tests still pass: 2025 pass and 0 fail in the spec run. I didn't see a unit-test summary line (the filter I used printed none), so the unit tests are unconfirmed.

**Cause:** In `src/Tokenizer.ts`, the task-list handling removes the `[ ]`/`[x]` marker from the item's text. It also has to remove it from the matching entry in `lexer.inlineQueue`. It did that by scanning from the end for the last queue entry that looked like a task. With several items, that entry could belong to a different item. Some items kept their `[ ]`/`[x]`, and later non-task text like `[ ] d` or `[x] g` lost its marker.

**Fix:** The scan now picks the queue entry whose `tokens` array is the same object as the item's first token's `tokens`. That one-line change is in `src/Tokenizer.ts` at line 626.

I didn't edit `lib/`; the esbuild step regenerated it.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites both pass.

The cause and fix are as I described earlier. The one-line change is in `src/Tokenizer.ts` at line 626.

## Fix
Branch crew/case-020-20261223150816, commit 485e6c09c509522de3f85336af681c14c3589030.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..8510ba77 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -623,7 +623,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
           itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
           for (let i = this.lexer.inlineQueue.length - 1; i >= 0; i--) {
-            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[i].src)) {
+            if (this.lexer.inlineQueue[i].tokens === (itemToken as Tokens.Paragraph).tokens) {
               this.lexer.inlineQueue[i].src = this.lexer.inlineQueue[i].src.replace(this.rules.other.listReplaceTask, '');
               break;
             }

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives the expected output.

I rebuilt with `npm run build:esbuild` and ran about 19 other inputs through `new Marked({silent:true}).parse()`. They covered:
- **Task markers inside a loose item's later blocks:** these stay literal text, in a paragraph (`[ ] b`, `[x] c`), a blockquote, or a nested list item (including an ordered list).
- **Variants of the marker:** `[X]`, a marker with no space after it (`[ ]a`), and `[ ]` with no text.
- **Markers inside other blocks:** headings and indented code.
- **A marker after the item's first paragraph:** after a nested task item, with several paragraphs in a row, and after non-task items.
- **Inputs that worked before:** tight task lists, `- [ ] [ ] a` (the second `[ ]` stays text), inline emphasis after the checkbox, and a non-task loose item.

Every output was correct.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The rebuild rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
