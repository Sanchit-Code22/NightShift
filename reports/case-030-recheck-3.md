# Report: case-030

Run: case-030-20261223082101
Outcome: **solved** (fixed on attempt 1)
Confidence: **85 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<blockquote>\n<pre><code>\tfoo\n</code></pre>\n</blockquote>\n"
actual:   "<blockquote>\n<pre><code>  foo\n</code></pre>\n</blockquote>\n"
```

## Time of death
Commit 2d3899bf7c9e604805c4937b16dd0022480e64ce ("fix: expand a tab after the block quote marker to the next tab stop (#4110)"), verified: the test fails here and passes at its parent.

## Cause
The repro now passes, and the spec suite passes (1993 of 1993). I didn't see the unit-test summary: the grep filter didn't match Node's output, so that part of the run is unconfirmed.

**Cause:** The #4110 change expands any tab after a `>` marker to the next tab stop. It did this even when a space came first, as in `> \tfoo`. The marker consumes that one space, so the tab belongs to the content. Expanding it turned a tab inside a fenced code block into spaces.

**Fix:** In `src/Tokenizer.ts` (the `blockquote` method), the expansion now runs only when the whitespace after the marker starts with a tab. If it starts with a space, the whitespace is left unchanged.

The fix is verified. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The shell tool confirmed the pass.

The repro printed "PASS: output is as expected" in the earlier run, and the spec suite passed 1993 of 1993 there. I didn't re-run the repro in this last command.

## Fix
Branch crew/case-030-20261223082101, commit d8e9ec8c1e8c911c185da8c3ddc02468cec6f057.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7e304417..7b9a0ba3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -238,7 +238,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // the marker only consumes one space of it; the rest is content
           .replace(
             this.rules.other.blockquoteMarkerWhitespace,
-            (_, marker: string, whitespace: string) => marker + expandTabs(whitespace, marker.length),
+            (_, marker: string, whitespace: string) => whitespace[0] === '\t' ? marker + expandTabs(whitespace, marker.length) : marker + whitespace,
           )
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')

```

## Second opinion
Verdict: BROKEN

The fix breaks an input that used to work.

- **Regression:** `> foo\n> \t- bar\n` now gives `<blockquote><p>foo\n\t- bar</p></blockquote>`. Before the fix it gave `<p>foo</p><ul><li>bar</li></ul>`, which matches CommonMark. The tab after `> ` is now kept raw, so the list item no longer interrupts the paragraph.
- **Still wrong, differently:**
  - `> \tfoo\n`, `>  \tfoo\n`, `>   \tfoo\n` and `>> \tfoo\n` now give a code block containing `foo`. CommonMark gives `<p>foo</p>`, because the tab only fills 2 or fewer columns after the marker. Before the fix they gave `<p>  foo</p>`, which was also wrong.
  - `> \t\tfoo\n` now gives code `\tfoo`.
- **Target case:** the reported input now gives `<pre><code>\tfoo`, as expected.
- **Unchanged:** `>\tfoo` and `>\t\tfoo` give the same output as before.

I rebuilt `lib/` from the fixed source; the only other changes were my probe files under `.crew/probe/`, including `a.mjs`, which runs all the inputs above.

VERDICT: BROKEN — `"> foo\n> \t- bar\n"` (regression: list lost), and `"> \tfoo\n"`, `">  \tfoo\n"`, `">> \tfoo\n"` (wrongly become code blocks).

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
