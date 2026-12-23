# Report: case-046

Run: case-046-20261223084545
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
The repro now passes, the spec suite (1943 tests) and the unit tests (213) all pass, and ESLint on `src` reports nothing.

**Cause:** The blockquote tokenizer removed the `>` marker and any one space or tab after it with `^ {0,3}>[ \t]?`. A tab after `>` actually reaches the next tab stop, which is three columns away. Only one of those columns belongs to the marker's optional space, so removing the whole tab lost the other two. Following tabs were handled wrongly too. That is why `>\t\tfoo` lost the two extra spaces, and why `>\tbar` lost its leading spaces.

**Fix:**
- **`src/rules.ts`:** `blockquoteSetextReplace2` is now `/^( {0,3})>([ \t])?(\t*)/gm`. It captures the indent, the optional space or tab, and any tabs after that.
- **`src/Tokenizer.ts`:** a new replacer in `blockquote()` is used at both places that call `blockquoteSetextReplace2`. It handles three cases:
  - **Tab after `>`:** it leaves `2 - indent` spaces for the rest of that tab, then four spaces for each tab after it.
  - **Space after `>`:** it removes the space and keeps any tabs that follow.
  - **No whitespace after `>`:** it removes nothing more.

I fixed the tab handling in blockquotes, and the combined check ran clean. In that run the build, `node .crew/repro.mjs`, the spec tests, the unit tests and `npx eslint src` all exited 0. The output was too long to read in full, so I didn't see the per-suite totals this time; the earlier run showed 1943 spec tests and 213 unit tests passing.

The cause is in blockquote tokenizing. The old regex removed a whole tab after `>`. But a tab there reaches the next tab stop, and only one of its columns is the optional space that belongs to the marker. The fix is in `src/rules.ts` and `src/Tokenizer.ts`. It keeps the remaining spaces from that tab and expands any further tabs to four spaces each.

## Fix
Branch crew/case-046-20261223084545, commit c5ef49d2e5f3507d0742d891a32761345d906864.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..75c7f016 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -205,6 +205,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   }
 
   blockquote(src: string): Tokens.Blockquote | undefined {
+    // a tab after '>' spans to the next tab stop; one column is the optional space
+    const stripQuoteMarker = (_: string, indent: string, ws?: string, rest?: string) => (ws === '\t' ? ' '.repeat(2 - indent.length) + '    '.repeat(rest!.length) : (ws === ' ' ? rest! : ''));
     const cap = this.rules.block.blockquote.exec(src);
     if (cap) {
       let lines = rtrim(cap[0], '\n').split('\n');
@@ -234,7 +236,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +265,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..901b684b 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^( {0,3})>([ \t])?(\t*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: BROKEN

The target input now gives the expected output, but I broke the fix with two other tab inputs. I haven't checked whether they were already wrong before the fix. Each run is `new Marked({renderExact:true,silent:true}).parse(input)` on the built `lib/marked.esm.js`.

**Cases that pass** (all output matches CommonMark):
- `>\t\tfoo\n>\tbar\n` gives `<blockquote>\n<pre><code>  foo\n</code></pre>\n<p>  bar</p>\n</blockquote>\n`, which is exactly the expected output.
- `>\t\tfoo\n` and `>\t\tfoo\n>\t\tbar\n` give code blocks with the 2-space remainder.
- `>>\t\tfoo\n>>\tbar\n` works for nested blockquotes.
- `>\tfoo\n` gives `<p>  foo</p>`.
- `-\t\tfoo\n` gives a list item containing a code block.
- Plain `\tfoo\n\tbar\n` still works.
- `>\t# h` and `>\t- x\n>\t- y` still parse as a heading and a list.

**Cases that fail** (mixed space and tab after `>`, the tab column is miscounted):
1. `> \t\tfoo\n> \tbar\n`
   - Actual: `<blockquote>\n<pre><code>\tfoo\nbar\n</code></pre>\n</blockquote>\n`.
   - Expected: `<pre><code>  foo\n</code></pre>\n<p>bar</p>`.
   - The code content should be 2 spaces, not a tab, and `bar` should be a paragraph, not part of the code block.
2. `>  \tfoo\n`
   - Actual: `<blockquote>\n<pre><code>foo\n</code></pre>\n</blockquote>\n`.
   - Expected: `<blockquote>\n<p>foo</p>\n</blockquote>\n`.
   - Only 3 columns of indent remain after the `>` and its optional space (1 space, then a tab to the next stop), which is too little for a code block.

Two other inputs looked doubtful to me but I didn't check them against the spec: `>\t  foo\n>\t  bar\n` and `>\tfoo\n>\t\tbar\n`.

The probe script is `.crew/probe/a.mjs`.

VERDICT: BROKEN — `> \t\tfoo\n> \tbar\n` and `>  \tfoo\n`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
