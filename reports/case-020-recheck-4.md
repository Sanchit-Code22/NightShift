# Report: case-020

Run: case-020-20261223092110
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
**Cause:** In `src/Tokenizer.ts`, the task-checkbox code removes the `[ ]`/`[x]` marker from the lexer's pending inline-text queue (`inlineQueue`). It did this by scanning backwards for the last queue entry that looked like a task (`listIsTask`). That entry is often not the item's own text. For example, `[ ] b` from item 1's second paragraph or `[ ] d` in a blockquote also matched. So the wrong text lost its marker, and the item's own text kept `[ ] a`.

**Fix:** I now pick the queue entry by identity, using the one whose `tokens` array is the item's first token's `tokens` array. That is a one-line change.

**Checks:**
- `node .crew/repro.mjs` passes and exits 0.
- `npm run test:specs` passes (2025 of 2025).
- `npm run test:unit` passes (251 of 251).

I didn't run lint or the type check.

## Fix
Branch crew/case-020-20261223092110, commit ca9fe35bf70f0726314d021366a0bfe5c0d3d8ac.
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

The fix holds. I ran 15 inputs through `new Marked({silent:true}).parse()` after `npm run build:esbuild`, and none gave a wrong output. The script is `.crew/probe/a.mjs`.

- **Reported input:** the output matches the expected HTML exactly.
- **Checkboxes elsewhere in an item:** `[ ]` or `[x]` in a later paragraph, a blockquote, a heading, a fenced code block or a nested list item stays literal text. Checkboxes in nested lists, including ones that are task items themselves, render correctly.
- **Normal task lists:** tight lists, loose lists and ordered lists give the right output. So do items followed by an indented code block, and a mix of paragraphs after the checkbox.
- **Items that aren't tasks:** `- [ ]` with no text, `- [x] ` with only a trailing space, and `- [ ] [ ] a` all give sensible output.

I only reviewed the output by eye. I did not run the spec or unit tests.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
