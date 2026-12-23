# Report: case-026

Run: case-026-20261223070115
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
**Cause:** `outputLink` in `src/Tokenizer.ts` removes `\[` and `\]` escapes from the whole link or image text with `outputLinkReplace`. That also stripped the backslash inside code spans, where it should stay literal.

**Fix:** I changed `outputLinkReplace` in `src/rules.ts`. It now also matches code spans and `` \` `` escapes, and `outputLink` leaves those matches unchanged. It only strips `\[` and `\]` outside code spans.

**Checks:**
- `npm run build:esbuild` succeeded, and `node .crew/repro.mjs` prints PASS and exits 0.
- `npm run test:specs` passed 2001 of 2001.
- `npm run test:unit` passed 243 of 243.
- I did not run lint, the type check or `npm run test:recheck`. The new regex has a lazy quantifier and a backreference, so a ReDoS scan is worth running.

## Fix
Branch crew/case-026-20261223070115, commit 2d4d1a4a05f4bb5af86d34fe59d2f1890f49a5b3.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..19caf982 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1].replace(rules.other.outputLinkReplace, (m, ticks, br) => br || m);
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..28a85042 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -43,7 +43,7 @@ try {
 export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
-  outputLinkReplace: /\\([\[\]])/g,
+  outputLinkReplace: /\\`|(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|\\([\[\]])/g,
   indentCodeCompensation: /^(\s+)(?:```)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,

```

## Second opinion
Verdict: HOLDS

The fix holds. I ran about 30 new inputs through `new Marked({silent:true}).parse` after `npm run build:esbuild`. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

**Reported cases:** all three now give the expected output (`<code>\]</code>`, `<code>\[</code>` and `alt="\]alt"`).

**Related inputs that still give correct output:**
- Code spans with longer fences: ``` ``\]`` ```, ```` ```\]``` ````, and ``` ``a`\]`` ```.
- Several code spans in one link: ``[`\]` and `\[`](u)``.
- Code spans mixed with plain escapes: ``[`a\]` \]](u)``.
- Code spans inside other markup: ``[**`\]`**](u)``.
- Reference-style links, both full (``[`\]`][r]``) and collapsed (``[`\]`]``).
- Links with titles or `<...>` destinations.
- A double backslash in a code span: ``[`\\]`](u)`` gives `<code>\\]</code>`.
- Escapes outside code spans, which still unescape: `[\]a](u)`, `[a\[b\]](u)`, `[\]](u)`, `![\]](u)` and ``[`a`\]](u)``.

**Odd outputs that look unrelated to the fix:** `` [\`x`](u) ``, `` [\`\]`](u) `` and `` [`\]](u) `` don't render as links. The first two have no `\]` inside a code span, and the third has an unclosed backtick. The fix only changes the unescape step in `outputLink` and the `outputLinkReplace` regex. The link-matching regex is untouched. I did not build the previous commit to confirm those three behaved the same before the fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
