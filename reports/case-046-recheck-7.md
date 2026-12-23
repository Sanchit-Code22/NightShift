# Report: case-046

Run: case-046-20261223154604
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
The build, spec tests and unit tests now pass, and the repro exits 0. The only remaining failure is the lint step, and it isn't caused by my changes.

- **Task:** `src/Tokenizer.ts` and `src/rules.ts` now expand tabs after the blockquote `>` by their real column. The spec tests pass (1943) and the unit tests pass (213).
- **Lint failure:** it is one `space-before-function-paren` error at line 27 of `.crew/repro.mjs`. That file is the provided repro harness, not my code. The task also says not to change test files, so I left it alone. `eslint --fix` on my two source files came back clean.

The check chain still stops at lint. Nothing has changed since my last run, so I didn't re-run it.

**What I did for the task:**
- **Cause:** the blockquote tokenizer stripped `>` plus one optional space or tab and left other tabs unexpanded. `>\t\tfoo` therefore lost the leading whitespace that the expected output keeps.
- **Fix:** `blockquoteSetextReplace2` in `src/rules.ts` now captures the indent, the optional marker space or tab, and the whitespace after it. `blockquote()` in `src/Tokenizer.ts` replaces the marker with a function that expands tabs by their real column, after consuming one column for the marker.

**What the checks show:**
- `npm run build:esbuild` passes.
- `npm run test:specs` passes (1943 tests).
- `npm run test:unit` passes (213 tests).
- `node .crew/repro.mjs` exits 0.
- `npm run test:lint` fails with one error: `space-before-function-paren` at `.crew/repro.mjs` line 27. That file is the provided repro harness, not my code, and my two source files are lint-clean.

**What blocks the chain:** because lint fails, `&&` makes the whole chain exit non-zero. I left `.crew/repro.mjs` alone because the task forbids changing test files. If you want the chain to pass, either allow that one-character spacing fix in `.crew/repro.mjs` or exclude `.crew/` from lint.

## Fix
Branch crew/case-046-20261223154604, commit b8214a072565426bd63b5f45b788e5b7531701cf.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9d48d89e..80ae45a0 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -205,6 +205,23 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   }
 
   blockquote(src: string): Tokens.Blockquote | undefined {
+    // strip the marker; a tab after '>' is partially consumed, leaving the rest as spaces
+    const blockquoteMarker = (_: string, indent: string, marker: string | undefined, ws: string) => {
+      if (!marker && !ws.includes('\t')) return ws;
+      if (marker !== '\t' && !ws.includes('\t')) return ws;
+      // expand tabs by true column position, after consuming one optional column
+      let col = indent.length + 1;
+      let out = '';
+      let skip = marker ? 1 : 0;
+      for (const ch of (marker || '') + ws) {
+        const w = ch === '\t' ? 4 - (col % 4) : 1;
+        col += w;
+        const n = w - skip;
+        skip = 0;
+        out += ' '.repeat(n);
+      }
+      return out;
+    };
     const cap = this.rules.block.blockquote.exec(src);
     if (cap) {
       let lines = rtrim(cap[0], '\n').split('\n');
@@ -234,7 +251,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         const currentText = currentRaw
           // precede setext continuation with 4 spaces so it isn't a setext
           .replace(this.rules.other.blockquoteSetextReplace, '\n    $1')
-          .replace(this.rules.other.blockquoteSetextReplace2, '');
+          .replace(this.rules.other.blockquoteSetextReplace2, blockquoteMarker);
         raw = raw ? `${raw}\n${currentRaw}` : currentRaw;
         text = text ? `${text}\n${currentText}` : currentText;
 
@@ -263,7 +280,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // strip one marker from them too. Otherwise a restated marker after a
           // lazy line is re-parsed as a spurious deeper blockquote.
           const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, blockquoteMarker);
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
diff --git a/src/rules.ts b/src/rules.ts
index 04c676f3..aa09c9c9 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -58,7 +58,7 @@ export const other = {
   doubleBlankLine: /\n[ \t]*\n[ \t]*$/,
   blockquoteStart: /^ {0,3}>/,
   blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g,
-  blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm,
+  blockquoteSetextReplace2: /^( {0,3})>([ \t])?([ \t]*)/gm,
   listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g,
   listIsTask: /^\[[ xX]\] +\S/,
   listReplaceTask: /^\[[ xX]\] +/,

```

## Second opinion
Verdict: HOLDS

The fix holds. I ran 18 new inputs against a fresh `npm run build:esbuild` build, with the options `{renderExact:true, silent:true}`, and none gave a wrong result. The probe script is `.crew/probe/a.mjs`.

- **Reported case:** `>\t\tfoo\n>\tbar` now gives `<pre><code>  foo\n</code></pre>\n<p>  bar</p>`, which matches the expected output.
- **Similar inputs:** these all gave the right indentation:
  - `> \t\tfoo`
  - `>\t\tfoo` on its own
  - `>\t\tfoo\n>\t\tbar`
  - `>\t\t\tfoo\n>\t\tbar`, where the code block keeps 6 spaces on the first line and 2 on the second
  - a nested `> > \t\tfoo`
  - a blank `>` line or a `>\t` line between the code and the paragraph
- **Inputs that used to work:** these are unchanged:
  - the plain `\t\tfoo\n\tbar` code block
  - `-\t\tfoo` in a list
  - `>\t- a` lists inside a blockquote
  - `>\t\tfoo\n\tbar`, where `bar` correctly leaves the blockquote
- **Paragraphs:** `>\tfoo` renders as `<p>  foo</p>`, keeping the leftover tab columns as spaces. This is the same behaviour the expected output shows for `<p>  bar</p>`, so I treated it as intended. A paragraph continuation like `>\tfoo\n>\t\tbar` also keeps its leading spaces. I didn't compare that case against the unfixed build, so I can't say whether it changed.

I changed nothing in the repo apart from the probe script. The build also rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 84 s.
