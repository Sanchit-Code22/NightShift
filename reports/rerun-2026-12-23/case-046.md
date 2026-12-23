# Report: case-046

Run: case-046-20261222222308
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
**Cause:** The blockquote tokenizer stripped the `>` marker plus one optional space or tab (`blockquoteSetextReplace2`). When a tab followed `>`, the whole tab was dropped. CommonMark says a tab after `>` is only partly consumed, because one column belongs to the marker. The rest of the tab, and any later tabs on the line, still count as indentation.

**Fix:**
- In `src/rules.ts`, the regex now also captures the whitespace after the optional marker space.
- In `src/Tokenizer.ts`, a new `stripQuoteMarker` replacer handles that match. When a tab follows `>`, it consumes one column and turns the remaining whitespace into spaces, using real tab-stop columns.
- Both places in `blockquote()` that stripped markers now use it.

`.crew/repro.mjs` now exits 0. All 1943 spec tests and 213 unit tests pass, and ESLint on `src` reported nothing.

The fix is verified. The full chain ran as one command and exited 0: `npm run build:esbuild && npm run test:specs && npm run test:unit && npx eslint src && node .crew/repro.mjs`. The build, spec tests, unit tests, ESLint and the repro script all passed.

## Fix
Branch crew/case-046-20261222222308, commit 16d0b0f653b42f161d2a928808d6188d76920124.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..7dc402c5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -115,6 +115,23 @@ function isLabelEndInsideToken(src: string, label: string, labelStart: number, r
   return false;
 }
 
+// strip a blockquote marker; if a tab follows it, one column is consumed and
+// the remaining whitespace is expanded to spaces so columns stay correct
+function stripQuoteMarker(_: string, marker: string, sp: string, rest: string) {
+  if (sp !== '\t') {
+    return rest;
+  }
+  let col = marker.length;
+  let out = '';
+  const ws = '\t' + rest;
+  for (let i = 0; i < ws.length; i++) {
+    const w = ws[i] === '\t' ? 4 - (col % 4) : 1;
+    out += ' '.repeat(w);
+    col += w;
+  }
+  return out.slice(1);
+}
+
 /**
  * Tokenizer
  */
@@ -234,7 +251,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +280,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..3ed31b95 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^( {0,3}>)([ \t]?)([ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input, but I found inputs that give the wrong output. Output is exact (`renderExact:true`). I ran 16 probes in `.crew/probe/a.mjs` after `npm run build:esbuild`.

**Passing:**
- The reported case, `>\t\tfoo\n>\tbar`, gives exactly the expected output.
- `>>\t\tfoo\n>>\tbar` gives `  foo` and `<p>  bar</p>` inside nested blockquotes.
- `>\t\tfoo` gives `  foo`.
- `>\t\t\tfoo` gives six spaces, as expected.
- `-\t\tfoo` and `> - \t\tfoo` give `  foo`.

**Wrong (CommonMark computes columns from tab stops):**
1. `> \t\tfoo\n` gives `<pre><code>\tfoo`. The `> ` marker leaves column 2, so the first tab is two columns wide. Four columns of indent are consumed, leaving `  foo` (two spaces), not a literal tab.
2. `> \t\tfoo\n> \tbar\n` gives `\tfoo\nbar`. The expected output is `  foo\nbar`, or `  foo` followed by a paragraph.
3. `> > \t\tfoo` gives `\tfoo`. This is the same bug in nested form.
4. `> \t foo` gives ` foo` (one space). The correct result is `foo`: two columns for the tab, then one space, then the four-space indent that makes the code block.
5. `1.\t\tfoo` gives ` foo` (one space), where I expected `  foo` (two spaces) at minimum. I did not work out the exact CommonMark result for this case.

**Likely wrong:**
- `>\tfoo\n>\tbar` gives `<p>  foo\n  bar</p>`. CommonMark gives `<p>foo\nbar</p>`. Likewise `> a\n>\tb` gives `a\n  b`. This follows the same convention as the expected output's `<p>  bar</p>`, so it may be consistent with the fix's intent, but it leaves leading spaces in paragraphs.

I did not compare against pre-fix behavior, so I can't say which of these are regressions and which were already wrong.

VERDICT: BROKEN — `> \t\tfoo`, `> \t\tfoo\n> \tbar`, `> > \t\tfoo`, `> \t foo`, `1.\t\tfoo`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
