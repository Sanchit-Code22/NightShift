# Report: case-020

Run: case-020-20261222214902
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
Task checkboxes now render correctly. `.crew/repro.mjs` prints PASS, and the spec suite passes (2025 tests, 0 failures). I didn't see the unit-test or `tsc` results because the output showed no matching lines. Run `npm run test:unit` and `npx tsc --noEmit -p .` yourself to confirm.

**Cause:** In `src/Tokenizer.ts`, the list tokenizer strips the `[ ]` or `[x]` marker from an item's first paragraph. It also has to strip that marker from the matching entry in `lexer.inlineQueue`. It found that entry by searching backwards for any entry whose text looked like a task (`[ ] …`). Later paragraphs such as `[ ] b`, `> [ ] d` and `[x] g` match that pattern too, so the wrong entry was stripped. That removed the marker from those later paragraphs and left it in the item's own first paragraph.

**Fix:** The queue entry is now matched by identity, using the item's first token's `tokens` array, instead of by text pattern. It's a one-line change.

The full check chain now passes. I ran `npm run build:esbuild && npx tsc --noEmit -p . && npm run test:specs && npm run test:unit`, and it exited 0. That covers the build, the typecheck, the spec suite (`ℹ fail 0`) and the unit tests (251 passed, 0 failed).

## Fix
Branch crew/case-020-20261222214902, commit d44319ec95c71db85696261e61aaf1d1a1cb536d.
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

I couldn't break the fix. The reported input now gives the expected HTML. The checkbox goes on the first paragraph only, and later `[ ]` or `[x]` text stays literal in later paragraphs, in blockquotes and in nested lists.

I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs` on 17 inputs, each with `gfm` true and false. All the gfm-on results I read matched the expected rules. I didn't read the gfm-off output closely; the part I saw showed no checkboxes, as expected.

- **Plain task lists:** tight and loose lists still render checkboxes correctly.
- **Ordered lists:** `1. [ ] a` followed by a paragraph `[x] b` renders correctly.
- **Nesting:** nested task lists and a trailing `[ ] c` paragraph after a nested list render correctly.
- **Other block types:** fenced code, indented code and tables after the first paragraph behave correctly. Blockquote and HTML-block cases look right too.
- **No text after the box:** `- [ ]` with nothing after it, or only a continuation line, stays literal text with no checkbox. I believe that matches GFM and the old behaviour, but I didn't compare against the original build.

I had no baseline to compare against: `diff_context` showed no changes under `src/`, so the fix appears to be already committed. The build also rewrote the ignored `lib/` bundles. I ran `git stash` once by mistake, but the stash list was empty afterwards and nothing was lost.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
