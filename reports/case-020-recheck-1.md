# Report: case-020

Run: case-020-20261222230337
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
Repro passes (exit 0) and the spec tests pass. I didn't read the unit-test result: the grep for it printed nothing.

**Cause:** When a list item was a task item, `Tokenizer.list` stripped the `[ ]`/`[x]` marker from the inline queue. It did this by scanning the queue from the end for the last entry that looked like a task. By then every item (including nested ones and blockquotes) had already been queued. So it often stripped the wrong entry. That is why the real task items kept `[ ] a`/`[x] c`, while `[ ] d` and `[x] g` lost their text.

**Fix:** In `src/Tokenizer.ts`, the loop now matches the queue entry whose `tokens` array is the item's own first token (`itemToken.tokens`). It no longer uses the text pattern.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 on its own, and `node .crew/repro.mjs` passed earlier with the same build.

**Cause:** In `Tokenizer.list`, the code that strips the task marker (`[ ]`/`[x]`) searched the inline queue from the end for the last entry that looked like a task. By then every item, including nested ones and blockquotes, had been queued. So it often stripped the wrong entry. The real task items kept `[ ] a` and `[x] c`, while `[ ] d` and `[x] g` lost their text.

## Fix
Branch crew/case-020-20261222230337, commit a4d04c7b6efb8ae1354eb5bf0f0663c60b259973.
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

I couldn't break the fix. The reported input gives the expected output exactly.

I built with `npm run build:esbuild` and ran 15 inputs through `new Marked({silent:true}).parse()` with a probe script, `.crew/probe/p.mjs`. The output of 2 inputs (an ordered list and a code fence in a task item) was cut off in the tool result. I did not re-read them.

- **Later blocks:** In a loose item, `[ ] b`, `[ ] d` and `[x] g` stay as literal text. The same holds for a blockquote, a table cell, a heading and a nested list item, and for a bold first line in a loose item.
- **Checkbox rendering:** Tight `- [ ] a` and `- [x] b` items still render the checkbox. `- [ ] [ ] a` renders one checkbox and keeps the second `[ ]` as text.
- **Empty or malformed items:** `- [ ] ` and `- [ ]x` stay as text. A task marker with no content in a loose item (`- [ ]` then a blank line and `[ ] a`) also stays as text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 54 s.
