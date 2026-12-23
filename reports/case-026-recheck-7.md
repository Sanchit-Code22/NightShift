# Report: case-026

Run: case-026-20261223151617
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
expected: "<p><a href=\"https://x.test/\"><code>\\]</code></a></p>\n<p><a href=\"https://x.test/\"><code>\\[</code></a></p>\n<p><img src=\"https://img.test/\" alt=\"\\]alt\"></p>\n"
actual:   "<p><a href=\"https://x.test/\"><code>]</code></a></p>\n<p><a href=\"https://x.test/\"><code>[</code></a></p>\n<p><img src=\"https://img.test/\" alt=\"]alt\"></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 05d546992b; older ones cannot be built).

## Cause
The repro passes and the existing spec and unit tests still pass.

**Cause:** `outputLink` in `src/Tokenizer.ts` strips `\[` and `\]` from the whole link or image text. It ran before inline tokenizing, so backslashes inside code spans were removed too.

**Fix:** `outputLinkReplace` in `src/rules.ts` now matches code spans first, and only a backslash-escape outside a code span is unescaped. `outputLink` leaves code-span matches unchanged. The `[` and `]` that the backslashes escape elsewhere in the text are still unescaped.

**Checks:** after `npm run build:esbuild`, `node .crew/repro.mjs` prints "PASS: output is as expected" and exits 0. `npm run test:specs` and `npm run test:unit` pass (the unit run shows 2001 pass, 0 fail). I only looked at the last 8 lines of the spec output, so I didn't confirm the spec counts. I didn't run lint, type checks or recheck.

The tool flagged a sandbox refusal on a macOS launch-services lookup during that run, but the results above came through. I didn't rerun anything outside the sandbox.

I reran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. The build and both test suites pass with the fix in place. I didn't run lint or the type checks.

## Fix
Branch crew/case-026-20261223151617, commit 2fdc42cde78ecece4d88ee420739fc2edb2ae52f.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..c759356b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1].replace(rules.other.outputLinkReplace, (m, _code, br) => br ?? m);
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..58a211db 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -43,7 +43,7 @@ try {
 export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
-  outputLinkReplace: /\\([\[\]])/g,
+  outputLinkReplace: /(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\([\[\]])/g,
   indentCodeCompensation: /^(\s+)(?:```)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran 28 inputs through `new Marked({silent:true}).parse`, using the script `.crew/probe/p.mjs`.

- **Reported input:** it now gives the expected output: `<code>\]</code>`, `<code>\[</code>` and `alt="\]alt"`.
- **Escapes outside code:** `[\]](u)`, `[a\]b](u)`, `[\[x\]](u)`, `![\]](u)` and `[\\]](u)` still unescape correctly. `[\`a\`\]](u)` and `[*\]*](u)` also come out right.
- **Code spans:**
  - `` `\]` `` alone and `` [``\]``](u) `` keep the backslash.
  - `` [`\\]`](u) `` and `` [`a\`](u) `` look right too.
  - `` [`\]](u)`] `` is not a link, which matches the spec.
  - `` [`\`]](u) `` is also not a link, with the code span kept as `` `\` ``.
- **Several code spans and nesting:** `` [`\]` `\[`](u) `` and `` [**`\]`**](u) `` are right.
- **Reference-style links and images:** `` [ref `\]`][r] ``, `` ![`\]` a][r] `` and `` [`\]`]: u `` all keep the backslash inside the code span.
- **Image alt text:** `` ![`\]`](u) `` and ``![a *b* `\]`](u)`` give `alt="\]"` and `alt="a b \]"`.
- **Entities:** `` [`&amp;`](u) `` still gives `&amp;amp;` inside the code span.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 63 s.
