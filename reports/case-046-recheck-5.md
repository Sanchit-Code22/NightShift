# Report: case-046

Run: case-046-20261223111204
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
The fix is in and `.crew/repro.mjs` now exits 0. The spec tests (1943) and unit tests (213) all pass. I did not run lint or the type check.

**Cause:** The blockquote tokenizer removed the `>` marker and one following character with `/^ {0,3}>[ \t]?/`. When a tab followed the `>`, that regex dropped the whole tab. CommonMark treats the tab as spaces up to the next tab stop, and only one column belongs to the marker. The leftover columns were lost, so `>\t\tfoo` lost its two extra spaces and the code block lost its indent.

**Fix:** I changed `blockquoteSetextReplace2` in `src/rules.ts` to `/^( {0,3}>)([ \t]*)/gm`. In `src/Tokenizer.ts` I added a helper, `stripQuoteMarker`, that expands tabs by column and then removes just one column. Both places that strip markers now use it: the main blockquote text and the nested-blockquote continuation.

## Fix
Branch crew/case-046-20261223111204, commit 1f778f3696b116bd6fe7a2023773629fb85e3ec1.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..fe07ff79 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -118,6 +118,11 @@ function isLabelEndInsideToken(src: string, label: string, labelStart: number, r
 /**
  * Tokenizer
  */
+function stripQuoteMarker(_match: string, prefix: string, ws: string) {
+  // remove the marker and one column of following whitespace, expanding tabs by column
+  return (ws.includes('\t') ? expandTabs(ws, prefix.length) : ws).slice(1);
+}
+
 export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   options: MarkedOptions<ParserOutput, RendererOutput>;
   rules!: Rules; // set by the lexer
@@ -234,7 +239,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +268,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..52240bae 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^( {0,3}>)([ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix.

- **Target input:** `>\t\tfoo\n>\tbar\n` now produces the expected `<blockquote>\n<pre><code>  foo\n</code></pre>\n<p>  bar</p>\n</blockquote>\n`.
- **Variants:** The same tab handling gave sensible output for nested blockquotes (`>>`) and for blockquotes with only a code line. It also worked for several tab and space mixes and for tabs inside list items (`-\t\tfoo`, `- foo` followed by a blank line and `\t\tbar`). Plain tab-indented code (`\tfoo\n\tbar\n`) still renders as before.
- **Suites:** `npm run test:specs` passed all 1943 tests. `npm run test:unit` exited 0, but I didn't read its pass and fail counts.
- **Open question:** `>\tfoo` renders as `<p>  foo</p>`, which keeps two leading spaces. That is consistent with the `<p>  bar</p>` in the expected output, but I didn't compare it against the pre-fix behavior.
- **Side effect:** `npm run build:esbuild` rewrote the git-ignored `lib/` files. `git status --short` printed nothing, and I added only `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
