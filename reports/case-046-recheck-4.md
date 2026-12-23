# Report: case-046

Run: case-046-20261223095537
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
expected: "<blockquote>\n<pre><code>  foo\n</code></pre>\n<p>  bar</p>\n</blockquote>\n"
actual:   "<blockquote>\n<pre><code>foo\n</code></pre>\n<p>bar</p>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1da8fb5da9; older ones cannot be built).

## Cause
**Cause:** When the blockquote tokenizer stripped the `>` marker, it removed the marker and one optional space or tab (`^ {0,3}>[ \t]?`). A tab after `>` expands to the next 4-column tab stop. Removing the whole tab dropped 3 columns instead of 1. That lost the 2 leftover columns, so `>\t\tfoo` lost its extra indentation and the code block came out as `foo`. It also lost the leading spaces in `>\tbar`.

**Fix:**
- In `src/rules.ts`, `blockquoteSetextReplace2` now captures the marker's indent and all whitespace after it: `/^( {0,3})>([ \t]*)/gm`.
- In `src/Tokenizer.ts`, a new `stripBlockquoteMarker` helper replaces both uses of that regex in `blockquote()`.
  - If the whitespace contains a tab, the helper expands it to spaces using 4-column tab stops, starting from the marker's column. It then drops one column.
  - If there is no tab, it drops one character, as before.

**Checks:**
- `node .crew/repro.mjs` prints PASS and exits 0.
- Spec tests and unit tests pass: 1943 spec tests and 213 unit tests, no failures.
- I did not run lint, the type checks or the ReDoS scan (`npm run test:lint`, `test:types`, `test:redos`).

## Fix
Branch crew/case-046-20261223095537, commit 08ae0765a757623f30018a9c1179fae6e99fb748.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..b223c1c0 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -78,6 +78,22 @@ function indentCodeCompensation(raw: string, text: string, rules: Rules) {
     .join('\n');
 }
 
+// Remove a blockquote marker and one optional following column. Tabs after the
+// marker are expanded to spaces (tab stops of 4) so partially consumed tabs keep their width.
+function stripBlockquoteMarker(_: string, indent: string, ws: string): string {
+  if (!ws.includes('\t')) {
+    return ws.slice(1);
+  }
+  let col = indent.length + 1;
+  let out = '';
+  for (const c of ws) {
+    const w = c === '\t' ? 4 - (col % 4) : 1;
+    out += ' '.repeat(w);
+    col += w;
+  }
+  return out.slice(1);
+}
+
 function isLabelEndInsideToken(src: string, label: string, labelStart: number, rules: Rules) {
   if (!label.includes('<')) {
     return false;
@@ -234,7 +250,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripBlockquoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +279,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripBlockquoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..7a525dad 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^( {0,3})>([ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The reported input now gives exactly the expected output, character for character, under the options `{"renderExact":true,"silent":true}`.

**What I ran:**
- I rebuilt with `npm run build:esbuild`.
- I tried 17 variants with `gfm` on and off, in `.crew/probe/a.mjs`.
- `npm run test:specs` and `npm run test:unit` both pass.

**Variants that gave sensible output:**
- `>\t\tfoo`, with a space before the tabs, and a following line with `>` and no tab all gave correct output.
- Two code lines in the blockquote came out as `  foo\n  bar`.
- Blockquotes separated by a blank line stayed separate.
- Three tabs gave 6 spaces of indentation.
- Nested blockquotes (`>>` and `> >`) behaved the same as the single-level case.
- `-\t\tfoo` and a list item followed by an indented code block gave correct code blocks.
- A plain tab-indented code block was unchanged.

**Possible divergence:** `>\tfoo` renders as `<p>  foo</p>`. CommonMark would strip the paragraph's leading whitespace and give `<p>foo</p>`. The expected output for the reported case also has `<p>  bar</p>`, so this looks like the intended behaviour. I didn't check whether `>\tfoo` gave the same output before the fix, because the source tree shows no uncommitted changes to compare against.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
