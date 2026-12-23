# Report: case-020

Run: case-020-20261223103454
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
The bug is fixed. `.crew/repro.mjs` now prints PASS, and the spec tests (2025) and unit tests (251) all pass.

**Cause:** In `src/Tokenizer.ts`, the list tokenizer strips the `[ ]` or `[x]` marker from a task item's text. To keep the queued inline source in step, it also edited the last entry in `lexer.inlineQueue` whose source looked like a task marker. That search ran backwards from the end of the queue. So it often hit a later paragraph that merely began with `[ ] b` or `[x] g`, or the nested content of a following item, instead of the item's own entry. The result was that real checkboxes kept their `[ ] ` text, while the unrelated paragraphs lost theirs.

**Fix:** The search now picks the queue entry whose `tokens` array is the item's own first token's `tokens`. It no longer guesses from the text.

I ran only the build, the repro, the spec tests and the unit tests. I didn't run lint or the type check.

The clean re-run passed. `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` exited 0, so the build, spec tests, unit tests and `.crew/repro.mjs` all succeeded. I didn't run lint or the type check.

## Fix
Branch crew/case-020-20261223103454, commit 6d9040af852068971d163e11cfee9226fe6d8e06.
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

I couldn't break the fix. After `npm run build:esbuild`, I ran about 25 new inputs through `new Marked({silent:true}).parse()`, and all of them gave correct output.

- **Reported input:** the output now matches the expected HTML exactly.
- **Only the leading checkbox is stripped:** `[ ]` or `[x]` in a later paragraph, a blockquote, a nested loose item, a table cell or a code block stays as literal text. Examples are `[ ] b`, `> [ ] d` and `[x] g`.
- **Edge cases:** these all rendered correctly.
  - ordered lists
  - `*` bullets
  - extra spaces or a tab after the marker
  - `[X]`
  - a heading, link or emphasis after the checkbox
  - a nested task list
  - a non-task item mixed with task items
  - an empty `- [ ]` item
  - `gfm:false`, which shows no checkbox
  - `parseInline`
- **Inputs that used to work:** they still give the same output. These are tight task lists, a loose list made loose by a blank line between items, and `- [ ] [x] a`.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` pass (2025 passed, 0 failed).

My probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. `lib/` was rebuilt by the build; `git diff` showed no changes to `src` or other tracked files.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 74 s.
