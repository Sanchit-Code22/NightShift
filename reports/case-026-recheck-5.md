# Report: case-026

Run: case-026-20261223104238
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
Repro passes and the spec tests pass (2001 pass, 0 fail). I didn't see the unit-test counts, because the output was filtered.

**Cause:** `outputLink` in `src/Tokenizer.ts` stripped `\[` and `\]` escapes from the link or image text before the text was tokenized as inline content. That also removed the backslash inside code spans, so `` `\]` `` became `` `]` ``.

**Fix:** I removed the `.replace(rules.other.outputLinkReplace, '$1')` call, so the text is passed through unchanged. The inline tokenizer already handles escapes outside code spans. The now-unused `outputLinkReplace` rule is still in `src/rules.ts`.

The build, spec tests and unit tests now pass in a single run. The command exited 0, and the repro printed `PASS` in the earlier run.

The fix is as described above: I removed the `\[` and `\]` unescaping in `outputLink` (`src/Tokenizer.ts`), so backslashes inside code spans in link and image text are kept.

## Fix
Branch crew/case-026-20261223104238, commit 7a1cb45275e858118a5167cba434db1b7db7ca4c.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index bfedacc0..071ad7fe 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -18,7 +18,7 @@ import type { MarkedOptions } from './MarkedOptions.ts';
 function outputLink(cap: string[], link: Pick<Tokens.Link, 'href' | 'title'>, raw: string, lexer: _Lexer, rules: Rules): Tokens.Link | Tokens.Image | undefined {
   const href = link.href;
   const title = link.title || null;
-  const text = cap[1].replace(rules.other.outputLinkReplace, '$1');
+  const text = cap[1];
   const isImage = cap[0].charAt(0) === '!';
 
   const outerInLink = lexer.state.inLink;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran 30 inputs through `new Marked({silent:true}).parse` (`.crew/probe/a.mjs`). The script prints every input and output.

- **Reported cases:** all three now match the expected output. They give `<code>\]</code>`, `<code>\[</code>` and `alt="\]alt"`.
- **Escapes outside code:** `[\]](u)`, `[a\]b](u)`, `![\]](u)` and `[\[x\]](u)` still unescape correctly, giving `]`, `a]b`, `]` and `[x]`.
- **Code spans:** double-backtick spans, `\\`, `\\]`, a trailing `\` and a bare `]` inside backticks all render literally.
- **Mixed content:** code mixed with plain text, `**`, `*` and inline HTML renders correctly.
- **Reference-style links and images:** `[`\]`][r]` and `![`\]`][r]` render correctly.
- **Title and multiple links:** an escaped `\]` in a link title is still unescaped. Two links on one line each keep their own `\]`.
- **Unclosed or escaped backticks:** `[`\]](u)`, `[\`x`](u)` and `[\`]`x`](u)` fall back to plain text. They match what I'd expect from CommonMark, and I didn't compare against a reference parser.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
