# Report: case-030

Run: case-030-20261223070625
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
The repro now passes. Spec tests and unit tests both report 0 failures.

**Cause:** In `Tokenizer.blockquote`, commit 2d3899b made `blockquoteMarkerWhitespace` expand every tab after the `>` marker into spaces. For `> \tfoo`, the marker took the one space and the tab was then turned into 2 spaces. A fenced code block, which should keep its tab, got `  foo`.

**Fix:** In `src/Tokenizer.ts`, tab expansion is now skipped when the whitespace after `>` starts with a space. The marker consumes that space and any tab after it stays literal. Whitespace that starts with a tab, such as `>\ttest` or `>\t\tfoo`, is still expanded, so the existing `tab_after_blockquote` and `blockquote_tab_indented_code` specs still pass.

Rebuilding refreshed the git-ignored `lib/` files. I did not commit anything.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, and `node .crew/repro.mjs` printed `PASS`. The two tab specs (`tab_after_blockquote`, `blockquote_tab_indented_code`) pass too.

**Cause:** Commit 2d3899b made `Tokenizer.blockquote` expand every tab after the `>` marker into spaces. For `> \tfoo`, the marker took the one space and the tab was then expanded to 2 spaces. A fenced code block, which should keep its tab, got `  foo`.

## Fix
Branch crew/case-030-20261223070625, commit 89adf39a000ba0b9a889884523b4c6f1e4ce6b8e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7e304417..9aee6746 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -238,7 +238,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // the marker only consumes one space of it; the rest is content
           .replace(
             this.rules.other.blockquoteMarkerWhitespace,
-            (_, marker: string, whitespace: string) => marker + expandTabs(whitespace, marker.length),
+            (_, marker: string, whitespace: string) => whitespace[0] === ' ' ? _ : marker + expandTabs(whitespace, marker.length),
           )
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')

```

## Second opinion
Verdict: BROKEN

The fix makes the reported case pass, but it breaks other inputs that behaved better or differently before. I built the fix (HEAD) and the parent commit and compared 19 inputs with `.crew/probe/p1.mjs`. No source files were changed.

**Passes:**
- `> ```\n> \tfoo\n> ```\n` now gives `<pre><code>\tfoo\n</code></pre>` inside the blockquote, as expected.
- `>\tfoo` inside a fence still gives 2 spaces (`  foo`).
- A double tab, a nested blockquote, `~~~` fences and an unclosed fence all keep the tab.

**Regressions:**
1. `> \tfoo\n` now renders `<blockquote><pre><code>foo` (a code block). The marker's optional space plus the tab is only 2 columns of indent, so CommonMark says this is a paragraph, not code. The parent commit gave `<p>  foo</p>`, which also had stray spaces but was not a code block.
2. `> # h\n> \tx\n` now renders `<h1>h</h1><pre><code>x`, again a code block from a 2-column indent. The parent commit gave `<p>  x</p>`.
3. `> - ```\n>   \tfoo\n>   ```\n` now gives `<code>  foo` (2 spaces). The parent commit gave 4 spaces, which matches CommonMark: the tab starts at column 4 and expands to 4 columns. The same loss of tab width probably applies to any `> ` followed by other whitespace.

**Cause:** the one-line change in `src/Tokenizer.ts` skips tab expansion whenever the whitespace after `>` starts with a space (`whitespace[0] === ' ' ? _ : …`). The leftover tab then reaches the block rules without being expanded, so its column width is lost.

VERDICT: BROKEN — `> \tfoo`, `> # h\n> \tx`, and `> - ```\n>   \tfoo\n>   ```\n`

I ran `npm run build:esbuild` twice on its own, and both runs exited 0. `src/` matches HEAD, so `lib/` is rebuilt from the fixed source. The probe results in my earlier answer came from that fixed build.

`git status --short` printed nothing, so `.crew/probe/` doesn't show as untracked. I didn't check why. It is probably git-ignored.

The verdict stands.

VERDICT: BROKEN — `> \tfoo`, `> # h\n> \tx`, and `> - ```\n>   \tfoo\n>   ```\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 111 s.
