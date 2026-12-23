# Report: case-020

Run: case-020-20261223133225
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
**Cause:** In `src/Tokenizer.ts`, the second pass over list items strips the `[ ]`/`[x]` checkbox text from the item's pending inline-queue entry. It picked that entry by scanning the whole inline queue from the end for the last entry whose source looked like a task marker. That entry often belonged to a different block. For example, `[ ] b`, `[ ] d` and `[x] g` are not checkboxes, but they matched. The real checkbox text was left in place, and the unrelated text lost its marker.

**Fix:** The loop now matches the queue entry whose `tokens` array is the item's own first token (`itemToken.tokens`). The change is one line.

**Checks:**
- `node .crew/repro.mjs` passes and exits 0.
- The spec tests and the 251 unit tests all pass, with 0 failures.
- I did not run lint, the type check or the full `npm test`.

## Fix
Branch crew/case-020-20261223133225, commit 71a9d24d98b8ec27cc54d340d07aed777d78122a.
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

I couldn't break the fix. The reported input now gives the expected output, and none of my other inputs gave a wrong result.

I ran 14 inputs under `{silent:true}`, `{silent:true,gfm:false}` and `{silent:true,pedantic:true}`. I read all of the default-option output and the start of the `gfm:false` output. I did not re-read the rest of the `gfm:false` output or the `pedantic` output in full, although I did see part of the `pedantic` output.

- **Reported input:** the output matches the expected HTML exactly, including the checkbox on `a`, `c` and `e`. The later `[ ] b`, `[ ] d` and `[x] g` stay as literal text.
- **Tight lists:** `- [ ] a` / `- [x] b` gives checkboxes with no `<p>`.
- **Loose lists:** `- [ ] a` / blank line / `- [x] b` gives checkboxes inside `<p>`.
- **Empty task item:** `- [ ]` followed by a blank line and text stays literal `[ ]`.
- **Lazy continuation:** `- [ ] a` with `[ ] b` on the next line keeps the second `[ ]` as text.
- **Other blocks in a loose item:** a heading (`# [x] h`), a fenced code block containing `[ ] c`, and a nested task item all render correctly.
- **Ordered lists:** `1. [ ] a` works the same way.
- **Non-task lists:** `- a` followed by `[ ] b` is untouched.
- **Emphasis after the checkbox:** `- [ ] *a*` still renders `<em>`.
- **Several later paragraphs:** extra `[ ]` and `[x]` paragraphs stay as text.
- **`gfm:false`:** no checkboxes, and every `[ ]` stays as text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 76 s.
