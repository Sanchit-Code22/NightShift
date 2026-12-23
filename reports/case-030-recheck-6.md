# Report: case-030

Run: case-030-20261223134740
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
**Cause:** The #4110 change expanded all whitespace after a `>` marker to the next tab stop. For `> \tfoo`, the space after the marker is the marker's own optional space. Expanding the tab that follows it turned it into spaces, so the code block got `  foo` instead of `\tfoo`.

**Fix:** In `src/Tokenizer.ts`, in the `blockquote` tokenizer, tab expansion now runs only when the whitespace after the marker starts with a tab, as in `>\tfoo`. If it starts with a space, the whitespace is left as is.

**Verification:** `node .crew/repro.mjs` prints PASS and exits 0, the spec suite passes (1993 of 1993), and the unit tests pass (243 of 243).

I didn't run lint or the type check. The build rewrote the git-ignored `lib/` bundles, which a commit leaves out.

## Fix
Branch crew/case-030-20261223134740, commit 3d6558d6edf107839e5548ad4c73824aa8526353.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7e304417..895e14fa 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -238,7 +238,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // the marker only consumes one space of it; the rest is content
           .replace(
             this.rules.other.blockquoteMarkerWhitespace,
-            (_, marker: string, whitespace: string) => marker + expandTabs(whitespace, marker.length),
+            (_, marker: string, whitespace: string) =>
+              // a space after the marker is its optional space; leave what follows untouched
+              whitespace.charCodeAt(0) === 32 ? marker + whitespace : marker + expandTabs(whitespace, marker.length),
           )
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported input and for the variants I tried. The one wrong output I found comes from list-item tab handling, which the fix doesn't touch.

I rebuilt with `npm run build:esbuild` and ran about 20 inputs from `.crew/probe/a.mjs`. The fix is `src/Tokenizer.ts`: when the blockquote marker is followed by a space, the whitespace after it is now left as is.

- **Reported input:** `> ```\n> \tfoo\n> ```` now gives `<pre><code>\tfoo\n</code></pre>` inside the blockquote, as expected.
- **Marker followed by a tab:** `>\tfoo` inside a fence gives `  foo`. That matches CommonMark, because the tab's first column is the marker's optional space.
- **Space then tab after the marker:** `>  \tfoo`, `>   \tfoo` and `>     \tfoo` keep the extra space and the tab, which looks right.
- **Other fences and nesting:**
  - `~~~` fences, an unclosed fence, a blank `>` line before the tab, and `\t\t` inside a fence all give correct output.
  - Nested `> > ` and a blockquote inside a list item (`- > `) also give correct output.
- **Outside a fence:**
  - `> \tfoo` gives an indented code block with `foo`.
  - `>\tbar` as a paragraph continuation gives `  bar`.
  - A tab-indented sublist inside a blockquote and `> 1.\tfoo` are unchanged.
  - A plain fence with a tab, outside any blockquote, is unchanged.
- **One output that looks wrong:** `- ```\n  \tfoo\n  ```` gives `  foo`, where CommonMark gives `\tfoo`. The same happens inside a blockquote (`> - ` followed by `>   \tfoo`). It also happens with no blockquote at all, so it's in list-item tab handling and not caused by this fix. I didn't check whether it already happened before the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
