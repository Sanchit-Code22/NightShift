# Report: case-020

Run: case-020-20261222182301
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
I fixed the task list bug in `src/Tokenizer.ts`; `.crew/repro.mjs` now passes.

**Cause:** after removing the `[ ]` from a task item's first block, `list()` also had to remove it from the text queued for inline parsing. It searched that queue backwards for the first entry that looked like a checkbox. A later block in the same item that started with `[ ]` or `[x]` (a second paragraph, a blockquote, a nested item's continuation) matched first. That block lost its literal marker, and the first line kept its own, so it showed up next to the rendered checkbox.

**Fix:** the queue length is now recorded before each item is tokenized. From that point, I pick the queued entry that belongs to the item's first block by identity rather than by what its text looks like. This removal now happens in the first pass over the items. The second pass only places the checkbox.

**Checks:**
- The build passes.
- The spec tests (2025 passing), unit tests (251 passing), UMD test and type checks all pass.
- `npm run test:lint` reports one error, a style issue at line 27 of `.crew/repro.mjs`. I left it because it's a test file you asked me not to change.

I didn't add a regression spec under `test/specs/new/`, because of the same instruction about test files.

The task list bug is fixed in `src/Tokenizer.ts`, and `.crew/repro.mjs` now passes. The combined check still fails at its last step, lint, on a file I didn't change.

**Cause:** after rendering a task item's checkbox, `list()` had to strip the `[ ]` from the text queued for inline parsing. It took the last queued entry that looked like a checkbox, which could be a later paragraph, blockquote or nested item. That block lost its literal `[ ]` or `[x]`, and the first line kept its own.

**Fix:** it now records the queue length before tokenizing each item. It then strips the marker only from the queued entry belonging to that item's first block.

**Checks:**
- **Passing:** the build, spec tests (2025), unit tests (251), UMD test and type 

## Fix
Branch crew/case-020-20261222182301, commit d43fd32e30df8a6347b5e5b57a5939948cd7c268.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..4b2c61be 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -603,8 +603,27 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       // First pass: tokenize items and finalize list.loose from spacers before placing checkboxes
       for (const item of list.items) {
         this.lexer.state.top = false;
+        const queueStart = this.lexer.inlineQueue.length;
         item.tokens = this.lexer.blockTokens(item.text, []);
 
+        const itemToken = item.tokens[0];
+        if (item.task && (itemToken?.type === 'text' || itemToken?.type === 'paragraph')) {
+          // Remove checkbox markdown from item tokens
+          item.text = item.text.replace(this.rules.other.listReplaceTask, '');
+          itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
+          itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
+          // Only strip the inline source of the first block, not later text that looks like a checkbox
+          for (let i = queueStart; i < this.lexer.inlineQueue.length; i++) {
+            const queued = this.lexer.inlineQueue[i];
+            if (queued.tokens === itemToken.tokens) {
+              queued.src = queued.src.replace(this.rules.other.listReplaceTask, '');
+              break;
+            }
+          }
+        } else {
+          item.task = false;
+        }
+
         if (!list.loose) {
           // Check if list should be loose
           const spacers = item.tokens.filter(t => t.type === 'space');
@@ -616,19 +635,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
 
       // Second pass: place task checkboxes using the final list.loose
       for (const item of list.items) {
-        const itemToken = item.tokens[0];
-        if (item.task && (itemToken?.type === 'text' || itemToken?.type === 'paragraph')) {
-          // Remove checkbox markdown from item tokens
-          item.text = item.text.replace(this.rules.other.listReplaceTask, '');
-          itemToken.raw = itemToken.raw.replace(this.rules.other.listReplaceTask, '');
-          itemToken.text = itemToken.text.replace(this.rules.other.listReplaceTask, '');
-          for (let i = this.lexer.inlineQueue.length - 1; i >= 0; i--) {
-            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[i].src)) {
-              this.lexer.inlineQueue[i].src = this.lexer.inlineQueue[i].src.replace(this.rules.other.listReplaceTask, '');
-              break;
-            }
-          }
-
+        if (item.task) {
           const taskRaw = this.rules.other.listTaskCheckbox.exec(item.raw);
           if (taskRaw) {
             const checkboxToken: Tokens.Checkbox = {
@@ -654,8 +661,6 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
               item.tokens.unshift(checkboxToken);
             }
           }
-        } else if (item.task) {
-          item.task = false;
         }
       }
 

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Reported input:** after `npm run build:esbuild`, the output now matches the expected HTML.
- **Old versus new:** I ran 6,552 combinations of item and continuation shapes through the pre-fix and fixed builds, with default, `gfm: false`, `pedantic` and `breaks` options. There were 117 distinct differences by option and input shape, and I didn't read each one. A script showed that 114 differ only in where the literal `[ ]` or `[x]` text sits. The other 3 are the same input, `- [ ]     [ ] code` followed by another task item, under three option sets. There the old build left the first marker in the text, and the new output is right.
- **Edge cases:** blockquotes with lazy lines, nested lists, CRLF line endings, link definitions, `<pre>`, a custom block extension, async parsing and `parseInline` showed nothing wrong.
- **Fuzzing:** 200,000 random inputs gave no crashes. None ended up with fewer checkboxes and literal markers combined than the old build.
- **Tests:** the spec tests (2025) and unit tests (251) all pass.

I wrote scripts only under `.crew/probe/`, and `diff.mjs` also generated a copy of the old source (`old-src/`) and its build (`old.mjs`) there. The required build rewrote the git-ignored `lib/` files. I changed no source or test files.

VERDICT: HOLDS

No further check is needed. The only files changed after the test run are my probe scripts, `.crew/probe/diff.mjs` and `.crew/probe/spaces.mjs`, and I ran both after writing them. No source or test files changed, so the spec and unit test results still apply.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 136 s.
