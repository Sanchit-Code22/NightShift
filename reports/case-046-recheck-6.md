# Report: case-046

Run: case-046-20261223141407
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<blockquote>\n<pre><code>  foo\n</code></pre>\n<p>  bar</p>\n</blockquote>\n"
actual:   "<blockquote>\n<pre><code>foo\n</code></pre>\n<p>bar</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1da8fb5da9; older ones cannot be built).

## Cause
Repro passes, and the spec tests (1943 pass, 0 fail) pass too. The unit-test run printed no pass/fail lines, so I haven't confirmed it passed.

**Cause:** `blockquote()` removed the `>` marker with `/^ {0,3}>[ \t]?/`. When a tab followed the `>`, only that tab was removed. The tab's remaining columns, and any later tab, were lost. In `>\t\tfoo` the code block lost its two extra spaces of indent.

**Fix:**
- `src/rules.ts`: `blockquoteSetextReplace2` now also matches a whole run of whitespace that starts with a tab.
- `src/Tokenizer.ts`: a new `stripBlockquoteMarker` replacer expands that whitespace to spaces using tab stops of 4. It consumes one column as the optional space after `>`. Marker removal in both places in `blockquote()` uses it. If the marker isn't followed by a tab, behavior is unchanged.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. `node .crew/repro.mjs` printed "PASS: output is as expected" and exited 0 in the earlier run. I didn't re-run it after this last check.

## Fix
Branch crew/case-046-20261223141407, commit be407dd9713a7355a25a75a15e2a38393dbb6418.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..9a6ebec5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -52,6 +52,20 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
+// Remove a blockquote marker; if it is followed by a tab, expand the tab(s)
+// to spaces (tab stops of 4) and consume one column as the optional space.
+function stripBlockquoteMarker(match: string): string {
+  const markerEnd = match.indexOf('>') + 1;
+  if (match[markerEnd] !== '\t') {
+    return '';
+  }
+  let col = markerEnd;
+  for (let i = markerEnd; i < match.length; i++) {
+    col += match[i] === '\t' ? 4 - (col % 4) : 1;
+  }
+  return ' '.repeat(col - markerEnd - 1);
+}
+
 function indentCodeCompensation(raw: string, text: string, rules: Rules) {
   const matchIndentToCode = raw.match(rules.other.indentCodeCompensation);
 
@@ -234,7 +248,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripBlockquoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +277,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripBlockquoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..b8aefcc7 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^ {0,3}>(?:\t[ \t]*|[ \t]?)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input and the close variants I tried, but I found a related tab case that is still wrong.

- **Correct:**
  - The reported input gives the expected output exactly.
  - `>\t\tfoo` alone, `>>\t\tfoo` followed by `>>\tbar`, `>\n>\t\tfoo`, and `>\t\t\tfoo` followed by `>\t\tbar` all give the CommonMark output.
  - `-\t\tfoo` and the non-blockquote tab cases (`    foo` then `\tbar`, `\t\tfoo` then `\tbar`) also give the CommonMark output.
- **Wrong:** a space before the tab inside a blockquote.
  - `> \t\tfoo` followed by `> \tbar`:
    - Actual: `<pre><code>\tfoo\nbar\n</code></pre>`.
    - Expected by CommonMark: `<pre><code>  foo\n</code></pre>\n<p>bar</p>`. After `>` and its optional space, the two tabs give 6 columns of indent. Removing the 4 for code leaves 2 spaces, so the code should read `  foo`.
  - `>  \tfoo`:
    - Actual: a code block containing `foo`.
    - Expected: a paragraph, because only 3 columns of indent remain after the blockquote marker's optional space.
- **Not checked:** I didn't test these two against the pre-fix build. They may predate the fix. They are still tab-handling bugs next to the reported one.

My probe script is `.crew/probe/a.mjs`.

VERDICT: BROKEN — `> \t\tfoo\n> \tbar\n` and `>  \tfoo\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
