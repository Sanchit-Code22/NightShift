# Report: case-046

Run: case-046-20261223073211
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
**Cause:** The blockquote tokenizer removed the `>` marker together with the whole tab after it (`blockquoteSetextReplace2` was `/^ {0,3}>[ \t]?/`). A tab after `>` should only give up one column, and later tabs should keep their real column positions. Here that dropped the two spaces the first tab should leave, so the code block and paragraph lost their expected two-space indent.

**Fix:**
- In `src/rules.ts`, the regex is now `/^( {0,3})>([ \t]*)/gm`.
- In `src/Tokenizer.ts`, a new `stripQuoteMarker` helper is used as the replace callback in both places that strip markers. It expands any tabs after the `>` into spaces by column and then removes one column. If there is no tab, it behaves as before.

`.crew/repro.mjs` now passes and exits 0. All 1943 spec tests and 213 unit tests pass, and `eslint src` reports nothing.

## Fix
Branch crew/case-046-20261223073211, commit 8887842d4f48a074088706a384151ad35c158af1.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..8247c856 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -52,6 +52,22 @@ function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, ra
   };
 }
 
+// strip a blockquote marker and one optional space; tabs in the following
+// whitespace are expanded to spaces by column so the marker consumes only one column
+function stripQuoteMarker(match: string, lead: string, ws: string) {
+  if (!ws.includes('\t')) {
+    return ws.slice(1);
+  }
+  let col = lead.length + 1;
+  let out = '';
+  for (const c of ws) {
+    const w = c === '\t' ? 4 - (col % 4) : 1;
+    out += ' '.repeat(w);
+    col += w;
+  }
+  return out.slice(1);
+}
+
 function indentCodeCompensation(raw: string, text: string, rules: Rules) {
   const matchIndentToCode = raw.match(rules.other.indentCodeCompensation);
 
@@ -234,7 +250,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +279,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, stripQuoteMarker);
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
Verdict: BROKEN

The fix doesn't hold. It breaks a case that used to work.

- **Target input:** `>\t\tfoo\n>\tbar\n` now gives the expected `<blockquote>\n<pre><code>  foo\n</code></pre>\n<p>  bar</p>\n</blockquote>\n`.
- **Regression:** a single tab after `>` now leaves spaces in the paragraph. Input `>\tfoo\n` gives `<blockquote>\n<p>  foo</p>\n</blockquote>\n`. CommonMark expects `<p>foo</p>`, and the old code did too, because the old regex `>[ \t]?` removed the tab outright.
- **Related breaks:**
  - `>\t\tfoo\n>\tbar\n` (target input) — the `<p>  bar</p>` in the expected output has the same leading spaces, but that is what the task expects.
  - `>  \tfoo\n>\tbar\n` gives `<p>  foo\n  bar</p>`.
  - `> a\n>\t\tb\n` gives `<p>a\n      b</p>`. The inner whitespace has no effect on the text of a paragraph continuation line, and CommonMark strips it, which gives `a\nb`.
  - `>\tfoo\n>\t\tbar\n` gives `<p>  foo\n      bar</p>`.
- **Cause:** `stripQuoteMarker` in `src/Tokenizer.ts` expands tabs to spaces after the marker. Paragraph text then keeps those spaces, because the block-level paragraph handling doesn't strip leading whitespace in this path. Before the fix the tab was removed and nothing was left behind.

I couldn't confirm the "used to work" part by running the old build, since that would mean changing files. I based it on reading the previous regex in the HEAD diff.

The probe script is `.crew/probe/a.mjs`.

VERDICT: BROKEN — `>\tfoo\n`, `>  \tfoo\n>\tbar\n`, `> a\n>\t\tb\n` and `>\tfoo\n>\t\tbar\n` all give paragraphs with spurious leading spaces.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 77 s.
