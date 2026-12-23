# Report: case-003

Run: case-003-20261222223751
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
expected: "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a></p>\n\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a>)</p>\n\n<p><a href=\"http://example.com/a(b\">http://example.com/a(b</a></p>\n\n<p><a href=\"http://www.example.com/a(b\">www.example.com/a(b</a> c</p>\n\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n\n<p><a href=\"http://example.com/a)b(c\">http://example.com/a)b(c</a>)</p>\n"
actual:   "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>)</p>\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>))</p>\n<p><a href=\"http://example.com/a\">http://example.com/a</a>(b</p>\n<p><a href=\"http://www.example.com/a\">www.example.com/a</a>(b c</p>\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n<p><a href=\"http://example.com/a)b(c)\">http://example.com/a)b(c)</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 7b1842b368; older ones cannot be built).

## Cause
The remaining `test:lint` failure isn't caused by my change. I didn't touch the files it flags, so I left them alone.

- **`.crew/repro.mjs`, line 27:** one style error (`@stylistic/space-before-function-paren`). This is the provided repro script, and I was told not to change test files.
- **`src/Tokens.ts`, line 1:** one warning about an unused `eslint-disable` directive. I didn't edit this file.

`git status` shows only `src/Tokenizer.ts` and `src/rules.ts` modified, and ESLint is clean on both. The build, `test:specs` and `test:unit` all pass, and `node .crew/repro.mjs` exits 0. Making `test:lint` exit 0 would mean editing the repro script, which I can't do under the task rules. If you want it clean, you would have to fix or exclude `.crew/repro.mjs` yourself.

`npm run test:lint` still fails, and nothing I changed causes it. I haven't edited anything since the last run, so the result is the same.

ESLint is clean on `src/Tokenizer.ts` and `src/rules.ts`, the only two files I changed. The build, `test:specs` and `test:unit` pass, and `node .crew/repro.mjs` exits 0.

To get `test:lint` to exit 0, you would need to fix or exclude `.crew/repro.mjs` yourself.

## Fix
Branch crew/case-003-20261222223751, commit 0ddcb64564389cd9fff407e909a3ad43ebc8c3b0.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..0becebee 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1495,6 +1495,17 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          // drop trailing ')' that have no matching '('
+          while (cap[0].endsWith(')')) {
+            let balance = 0;
+            for (let i = 0; i < cap[0].length; i++) {
+              const c = cap[0].charCodeAt(i);
+              if (c === 40) balance++;
+              else if (c === 41) balance--;
+            }
+            if (balance >= 0) break;
+            cap[0] = cap[0].slice(0, -1);
+          }
         } while (prevCapZero !== cap[0]);
         text = cap[0];
         if (cap[1] === 'www.') {
diff --git a/src/rules.ts b/src/rules.ts
index 857c8bea..348e1b4c 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -684,7 +684,7 @@ const inlineGfm: Record<InlineKeys, RegExp> = {
     .replace('protocol', _caseInsensitiveProtocol)
     .replace('email', edit(_extendedEmail).replace('@', '(@)').getRegex())
     .getRegex(),
-  _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
+  _backpedal: /(?:[^?!.,:;*_'"~&]+|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~]+(?!$))+/,
   // Retained for Lexer.rules backwards compatibility; Tokenizer.del uses delLDelim/delRDelim.
   del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
   text: gfmText(true),

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran the six inputs from the report and about 35 new ones through `parseInline`, and every output matched what the fix should give.

- **Reported inputs:** all six now produce the expected HTML.
- **Balanced and nested parentheses:** `a(b)c`, `a((b)`, `a(b)(c)`, `a(b(c)d)e`, `Foo_(bar)`, `a(b?x=(1)).` and `(http://…a(b))` all keep the right parentheses. Unmatched trailing `)` are dropped, as in `a)`, `a))` and `a(b)))`.
- **Trailing punctuation:** `.`, `,`, `:`, `*`, `_`, `~~` and `</b>` after a link are stripped correctly.
- **Wrapping:** links inside `*…*`, `**…**` and `~~…~~` come out right.
- **`www.` and email:** `www.example.com/a(b))` and `www.a.com/(x)y)` behave correctly, and `foo@bar.com(x)` is unaffected.

`http://example.com/a(b)]` includes the `]` in the link as `%5D`. This looks like existing behavior rather than a regression from the fix, but I didn't check it against a build without the fix.

I only added `.crew/probe/a.mjs`. `npm run build:esbuild` rebuilt the git-ignored `lib/` bundles, and I changed nothing else.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 69 s.
