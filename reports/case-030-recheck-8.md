# Report: case-030

Run: case-030-20261223165257
Outcome: **solved** (fixed on attempt 1)
Confidence: **100 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 20 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 15 | 15 |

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
Fixed: the repro now passes (`node .crew/repro.mjs` exits 0). The spec tests report 1993 passing and 0 failing. I did not check the unit-test results. That command printed nothing, because my filter matched only `# pass` and `# fail` lines, and the output uses `ℹ pass` and `ℹ fail`. I also didn't run lint or the types check.

**Cause:** commit 2d3899b made the blockquote tokenizer expand whitespace after the `>` marker to the next tab stop. It did this for every whitespace run, even one starting with a space, as in `> \tfoo`. Expanding that run turned the tab into spaces, which broke the literal tab inside the fenced code block.

**Fix:** in `src/Tokenizer.ts`, `blockquote()` now expands tabs only when the whitespace right after the marker starts with a tab. A run that starts with a space is left unchanged.

The build, spec tests and unit tests now pass together. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command and it exited 0. That covers the unit-test check I skipped earlier. I didn't run lint or the types check.

## Fix
Branch crew/case-030-20261223165257, commit 170028835ba0242fdee5ce771332976b1d48c2d8.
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
Verdict: HOLDS

The fix holds. I couldn't break it with 20 new inputs.

- **Reported case:** `> ```\n> \tfoo\n> ```` now gives `<pre><code>\tfoo\n</code></pre>` inside the blockquote, matching the expected output.
- **Close variants:** a tab after a plain `> ` marker is now kept literally in fenced code. This held with a doubled tab, a space before the tab, `  \t` and nested `> > ` blockquotes. A tab in the middle of a line was also kept (`a\tb`).
- **Tab right after `>`:** `>\tfoo` inside a fence still gives `  foo`. The tab expands and one column is consumed, which is the CommonMark result.
- **Other contexts:** lists were unchanged, such as `> - a\n>\t- b`, `> 1.\tfoo` and `> -\tfoo`. A fenced block inside a list item with a tab (`- ```\n\tfoo\n  ```) was also unchanged and correct (`  foo`).
- **Comparison with the previous commit:** I rebuilt both versions and ran the same inputs. The only changed outputs are the tab-after-marker cases, and each changed in the right direction. `> \tfoo` and `> \tfoo\n> \tbar` were paragraphs before and are now indented code blocks (`foo`), which is correct. `> \n> \tcode` changed the same way.
- **Left as is:** `> a\n>\tb` gives `a\n  b` inside the paragraph, with two leading spaces on the second line. That output was identical before the fix, so the fix didn't introduce it. The probe is `.crew/probe/p.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
