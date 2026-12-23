# Report: case-011

Run: case-011-20261222224926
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
expected: "<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"0\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<blockquote>\n<ol start=\"2\">\n<li>b\nc</li>\n</ol>\n</blockquote>\n</blockquote>\n</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ul>\n<li></li>\n</ul>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li></li>\n</ol>\n</blockquote>\nc</li>\n</ul>\n<hr>\n<ul>\n<li>a<blockquote>\n<ol start=\"2\">\n<li>b\nc\nd</li>\n</ol>\n</blockquote>\n</li>\n</ul>\n"
actual:   "<p>An error occurred:</p><pre>Cannot read properties of undefined (reading &#39;raw&#39;)\nPlease report this to https://github.com/markedjs/marked.</pre>"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 3993763cf5; older ones cannot be built).

## Cause
The change is complete and the checks that cover it pass. `npm run test:lint` still exits 1, for a reason outside my change.

- **Repro:** `node .crew/repro.mjs` exits 0 after `npm run build:esbuild`.
- **Specs and unit tests:** `npm run test:specs` and `npm run test:unit` both passed in the combined run (2059 spec tests and 288 unit tests, no failures).
- **Source lint:** `npx eslint src` is clean.
- **`npm run test:lint`:** it fails with one error, a space before the function parentheses at `.crew/repro.mjs:27`. That file is the provided repro, not part of the change, so I left it alone. I also re-ran lint with my change stashed. It printed no lint output in the tail I kept, so that run doesn't show whether the error was already there.
- **Stash restored:** `git status` shows only `src/Tokenizer.ts` modified.

`npm run test:lint` still fails, and my change doesn't cause it. I haven't fixed it.

- **The failure:** ESLint reports one error, at `.crew/repro.mjs:27:8`, "Unexpected space before function parentheses" (`@stylistic/space-before-function-paren`).
- **Why it isn't mine:** I never edited that file. `git status` shows only `src/Tokenizer.ts` modified. The file is the repro the task supplied, and the task says not to change test files, so I left it as is.
- **My change is lint-clean:** `npx eslint src` reports nothing.
- **Other checks:**
  - After the fix, `node .crew/repro.mjs` exits 0.
  - `npm run test:specs` and `npm run test:unit` pass (2059 spec tests, 288 unit tests, no failures).

**The fix:** in `blockquote()` in `src/Tokenizer.ts`, the list-continuation branch re-parses the list with `this.list(newText)`. That call saw the outer item's text token as `lexer.state.lastToken` and rejected lists that don't start with a bullet or `1.`. I now clear `lastToken` around the call and restore it afterwards, and I restore `state.top` too.

To make the lint command pass, the user would need to fix the spacing at `.crew/repro.mjs:27`, or exclude `.crew/` from ESL

## Fix
Branch crew/case-011-20261222224926, commit cc5564895035185ed1c2c97babfbe55d56953ae5.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3cd1b8b3..1b3d58ca 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -360,7 +360,14 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;
           const newText = oldToken.raw + '\n' + lines.join('\n');
+          // re-lexing the list from its own start: the outer lastToken must not
+          // make it look like a list interrupting a paragraph
+          const outerLastToken = this.lexer.state.lastToken;
+          this.lexer.state.lastToken = undefined;
           const newToken = this.list(newText)!;
+          this.lexer.state.lastToken = outerLastToken;
+          // list items leave state.top changed; the enclosing blockquote needs its own
+          this.lexer.state.top = top;
           tokens[tokens.length - 1] = newToken;
 
           // The list raw has no '>' markers, so it cannot be cut out of `raw`.

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 23 inputs with `{silent:true}`, in `.crew/probe/a.mjs`. The same inputs also ran with `gfm:false` and with `pedantic:true`, and none produced "An error occurred" or a crash.

- **Reported cases:** all six sub-cases from the report give the expected HTML when run individually, including `start="2"` and `start="0"`, the double blockquote, and the empty `-` and `2.` items followed by `c`. I did not run the full seven-block input as a single document or compare its output to the expected text mechanically. I checked the individual outputs by eye.
- **Similar inputs:** these also parse without errors and look sensible:
  - `1.`, `2)`, `-` and `*` markers inside the blockquote, and a five-digit start number
  - a multi-item list inside the blockquote
  - lazy continuation lines
  - a nested list, a nested blockquote, a fenced code block, `---` and `# h` inside the blockquote
  - a blank line before the lazy line
  - an ordered-list parent
- **Unrelated oddity:** `> - a\n> > 2. b\nc` renders the nested ordered list outside the first list item. It doesn't error. I did not check whether this behaved the same before the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 87 s.
