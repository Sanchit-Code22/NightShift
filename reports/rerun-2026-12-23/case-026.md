# Report: case-026

Run: case-026-20261222215621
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
**Cause:** `outputLink` in `src/Tokenizer.ts` strips backslash escapes (`\[` and `\]`) from the link or image text with `outputLinkReplace`. It ran over the whole text, including code spans, where a backslash is literal. So `` `\]` `` came out as `` `]` ``.

**Fix:**
- In `src/rules.ts`, `outputLinkReplace` now matches code spans first, so they pass through untouched. It also matches other `\x` pairs, which stops an escaped backtick from starting a code span. Only `\[` and `\]` outside code spans are unescaped.
- In `src/Tokenizer.ts`, the `replace` call now uses a callback. It returns the bracket for an escape match and the original text for anything else.

`.crew/repro.mjs` now prints PASS and exits 0, and the spec and unit suites both pass (the unit run reported 2001 pass, 0 fail). I didn't run the lint, types or recheck scripts.

The fix is in. `` [`\]`](https://x.test/) `` now keeps the backslash inside the code span, so the three inputs give the expected output.

`npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. The repro script `.crew/repro.mjs` printed PASS and exited 0 in the earlier run. I didn't run lint, the type check or the regex backtracking check (`test:recheck`).

## Fix
Branch crew/case-026-20261222215621, commit 27080e925466375a4dfe801a6c1ac4d113e1407f.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..64429bfc 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1].replace(rules.other.outputLinkReplace, (m, _ticks, bracket) => bracket ?? m);
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;
diff --git a/src/rules.ts b/src/rules.ts
index 8fe88ca5..5b77609d 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -43,7 +43,7 @@ try {
 export const other = {
   codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm,
   listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,
-  outputLinkReplace: /\\([\[\]])/g,
+  outputLinkReplace: /(`+)(?!`)[^`]*?\1(?!`)|\\([\[\]])|\\[\s\S]/g,
   indentCodeCompensation: /^(\s+)(?:```)/,
   beginningSpace: /^\s+/,
   endingHash: /#$/,

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After `npm run build:esbuild`, all three inputs from the report give the expected output. That is `\]` and `\[` kept inside the code spans, and `alt="\]alt"` on the image.

I ran 27 other inputs through `new Marked({silent:true}).parse()`, and each one gave the correct HTML. The script is `.crew/probe/a.mjs`. They covered:
- **Code spans with surrounding text:** `[a`\]`b](u)`, `[`\\]`](u)` (`\\]` stays literal) and `[\\`\]`](u)`.
- **Double-backtick spans:** ``[``\]``](u)`` and ``[`` ` \] ``](u)``.
- **Spans and escapes together:** two code spans in one link, `[`a`\]](u)`, `[\]`x`](u)` and `[`\]`\]](u)`.
- **Other link forms:** reference links and collapsed references, images with `\[`, a title and emphasis, and `[a](u`\]`)`.
- **Inputs that already worked:** `[\]](u)`, `![\]](u)`, `[`]`](u)` and plain `` `\]` ``.

`npm run test:specs` and `npm run test:unit` exit 0. The unit run shows 2001 pass and 0 fail.

The build rewrote the ignored files in `lib/`. I changed nothing else except the probe script.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 60 s.
