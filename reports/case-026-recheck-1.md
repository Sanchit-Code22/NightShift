# Report: case-026

Run: case-026-20261222231123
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
Backslash escapes inside code spans in link and image text were being stripped, so `[`\]`](url)` rendered `]` instead of `\]`. `.crew/repro.mjs` now passes and exits 0. The spec suite passes with 2001 tests and 0 failures. I did not capture the unit-test or lint results, so those are unchecked.

**Cause:** `outputLink` in `src/Tokenizer.ts` removed `\[` and `\]` from the link text with `outputLinkReplace`, before the text was tokenized. That pass didn't distinguish code spans, so the backslash inside a code span was removed too.

**Fix:** I changed `outputLinkReplace` in `src/rules.ts` so it also matches whole code spans, and the replacement callback in `outputLink` leaves those spans unchanged. It still unescapes `\[` and `\]` everywhere else.

The code-span matching is a regex approximation of the CommonMark rule, so unusual backtick patterns could still be mishandled.

The fix holds. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0. That covers the build, the spec suite and the unit tests. I did not run lint.

## Fix
Branch crew/case-026-20261222231123, commit fef3c8320b8d2e2538d463eacaec81b19c256828.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..55a03cbd 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1].replace(rules.other.outputLinkReplace, (m, _ticks, ch) => ch ?? m);
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..ee9a0598 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -43,7 +43,7 @@ try {
 export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
-  outputLinkReplace: /\\([\[\]])/g,
+  outputLinkReplace: /(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|\\([\[\]])/g,
   indentCodeCompensation: /^(\s+)(?:```)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,

```

## Second opinion
Verdict: HOLDS

The fix holds for the reported input and for every variant I tried.

I rebuilt with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/a.mjs` and `.crew/probe/b.mjs`. The fix changes `outputLinkReplace` in `src/rules.ts` to skip code spans, and the callback in `outputLink` in `src/Tokenizer.ts` to match.

**Reported input:** all three cases now give `\]`, `\[` and alt `\]alt`, as expected.

**Variants that still work:**
- **Plain escapes:** `[a\]b](u)` gives `a]b`, and `[a\[b\]](u)` gives `a[b]`.
- **Mixed text:** `[`a` \] `b`](u)` unescapes the bare `\]` and leaves the code spans alone.
- **Longer fences:** a double-backtick span such as ``[``a`\]``](u)`` keeps `\]` inside the code.
- **Multiple spans:** `[`\]`\]`\]`](u)` gives code, then `]`, then code.
- **Images:** `![\[`\]`](u)` gives alt `[\]`.
- **Reference links:** `[`\]`][r]` and the shortcut form with a matching definition render correctly.
- **Titles:** a link title on a code-span link still works.
- **Other cases:** an escaped backtick before a code span, and a code span that runs across a line break, also behave sensibly.

**Two oddities, probably not from the fix:**
- `[`a\]](u)` renders as literal text with no link.
- `[\`\]`](u)` also renders as literal text with no link.

I didn't confirm that. I didn't build the pre-fix commit to compare, so it's an inference from the diff, which doesn't touch the link-matching rule. If you want it settled, build `HEAD~1` and run `.crew/probe/b.mjs` against it.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
