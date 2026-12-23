# Report: case-044

Run: case-044-20261223072942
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
expected: "<p>xwww.example.com</p>\n\n<p>a.www.example.com</p>\n\n<p>&lt;www.example.com&gt;</p>\n\n<p>visit <a href=\"http://www.example.com\">www.example.com</a></p>\n\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n\n<p>(<a href=\"http://www.example.com\">www.example.com</a>)</p>\n\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n"
actual:   "<p>x<a href=\"http://www.example.com\">www.example.com</a></p>\n<p>a.<a href=\"http://www.example.com\">www.example.com</a></p>\n<p>&lt;<a href=\"http://www.example.com%3E\">www.example.com&gt;</a></p>\n<p>visit <a href=\"http://www.example.com\">www.example.com</a></p>\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n<p>(<a href=\"http://www.example.com\">www.example.com</a>)</p>\n<p><em><a href=\"http://www.example.com\">www.example.com</a></em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is ee6b45fa00; older ones cannot be built).

## Cause
I fixed it in `src/rules.ts`, and `.crew/repro.mjs` now exits 0. `npm run test:specs` and `npm run test:unit` both exited 0 after the fix. My grep for their pass/fail counts printed nothing, so I have the exit codes but not the totals. I didn't run the other `npm test` steps (umd, cjs, types, lint).

**Cause:** The inline `text` rule in `src/rules.ts` stopped before every `www.`, wherever it appeared. That let the autolink rule match `www.` in the middle of a word (`xwww…`, `a.www…`) and right after `<`.

**Fix:** I removed `www\.` from the text rule's general stop lookahead. I added `[\s(](?=www\.)` so text stops before `www.` only after whitespace or `(`. `*` and `_` already stop text, so `*www…*` and `_www…_` still link. A `www.` at the start of a line is still matched by the url rule.

## Fix
Branch crew/case-044-20261223072942, commit 9f748d4138effa58c25e5a41558fa3b61aef43e4.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index d74f2e23..1c50792f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -586,7 +586,7 @@ const inlineGfm: Record<InlineKeys, RegExp> = {
     .getRegex(),
   _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
   del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
-  text: edit(/^(?:[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|www\.|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/)
+  text: edit(/^(?:[^a-zA-Z0-9](?=emailProtocol)|[\s(](?=www\.)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|$)|[\s(](?=www\.)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/)
     .replace('protocol', _caseInsensitiveProtocol)
     .replace(/emailProtocol/g, /(?:mailto|xmpp):/)
     .getRegex(),

```

## Second opinion
Verdict: BROKEN

The fix doesn't produce the expected output for the `<www.example.com>` line, so the fix is broken.

I rebuilt with `npm run build:esbuild`, ran the full reported input and about 35 other inputs under `.crew/probe/`, and compared the results.

- **Fixed correctly:** `xwww.example.com` and `a.www.example.com` are now plain text. The `visit`, `*…*`, `(…)` and `_…_` cases still autolink correctly.
- **Still wrong:** `<www.example.com>` now gives `<p>&lt;www.example.com&gt;</p>`. The expected output is `<p>&amp;lt;www.example.com&gt;</p>`, which renders as the literal text `&lt;www.example.com>`. The fix emits `&lt;` where the expected output has `&amp;lt;`, so the text content differs and the HTML comparison fails.
- **Actual output before the fix:** it already had `&amp;lt;` for this line, so the fix changed that part away from the expected value.
- **Likely cause (not confirmed in the source):** the expected output looks like `<` being escaped twice, once into `&lt;` and again into `&amp;lt;`. The fix stops that second escape.
- **Variants:** `a <www.example.com>` and `&lt;www.example.com>` also give `&lt;…&gt;` and so don't match the expected `&amp;lt;…` form.
- **Other inputs:** no wrong output turned up. The cases I ran were:
  - `~~…~~`, `**…**`, `[a](b) www…`, a tab-indented line, inline code and `http://www…` in a string.
  - Trailing `.`, `)` and `_`.
  - A leading `é`.
  - `gfm:false`.

I changed nothing outside `.crew/probe/`. The build rewrote the git-ignored `lib/` files.

VERDICT: BROKEN — input `<www.example.com>` (alone, or inside the full reported input) gives `<p>&lt;www.example.com&gt;</p>` instead of the expected `<p>&amp;lt;www.example.com&gt;</p>`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
