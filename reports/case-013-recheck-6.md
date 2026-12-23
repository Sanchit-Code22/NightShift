# Report: case-013

Run: case-013-20261223131008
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
x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<p><a href=\"%C2%A0/url%C2%A0\" title=\"title\">x</a></p>\n<p><a href=\"/url\" title=\"title\">x</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c732dd2221; older ones cannot be built).

## Cause
Link destinations lost their non-ASCII whitespace characters, and I fixed that in `src/Tokenizer.ts`. `node .crew/repro.mjs` now passes and exits 0. The spec suite passes (2053 tests, 0 failures). I didn't capture the unit-test or lint results.

**Cause:** `Tokenizer.link` called `String.prototype.trim()` on the destination (`trimmedUrl`, and `href` again later). `trim()` strips all Unicode whitespace, including U+00A0, U+1680, U+2003, U+3000 and U+FEFF. CommonMark only allows ASCII space, tab and newline around a destination, so a leading or trailing NBSP was wrongly removed.

**Fix:** Both `trim()` calls now strip only `[ \t\n]` from the ends, using `replace(/^[ \t\n]+|[ \t\n]+$/g, '')`. The link regex already treated only ASCII whitespace as a separator.

The fix is confirmed. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran as one command and exited 0. That covers the build, the spec suite and the unit tests. `node .crew/repro.mjs` also passed earlier. I haven't run lint (`npm run lint`) or the type check (`npm run test:types`).

## Fix
Branch crew/case-013-20261223131008, commit 35e833f0cf7225ec5bb820981c76386ce3939b61.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..676b11e7 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -937,7 +937,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      const trimmedUrl = cap[2].replace(/^[ \t\n]+|[ \t\n]+$/g, '');
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -985,7 +985,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
+      href = href.replace(/^[ \t\n]+|[ \t\n]+$/g, '');
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. The change is in `src/Tokenizer.ts`: `trimmedUrl` and `href` are now trimmed with `/^[ \t\n]+|[ \t\n]+$/g` instead of `.trim()`, so non-ASCII whitespace stays in the URL.

I rebuilt with `npm run build:esbuild` and ran probes under `.crew/probe/` (`p1.mjs`, `p2.mjs`, `p3.mjs`). `npm run test:specs` passes, 2053 of 2053.

- **Whitespace characters in the URL:** NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF are kept and percent-encoded, as expected. Leading, trailing and both-sides placement all work for links and images. This includes `[x](<U+00A0/url U+00A0> "title")` and `[x](U+00A0/url U+00A0"title")`.
- **Regressions with ASCII:** ASCII space, tab and newline are still trimmed. I checked `[x](\n/url\n)`, `[x](  /url  )`, `[x](/url\t"t")`, `[x]()`, `[x]( )`, `[x](<a b> "t")`, `[x](/url (t))` and `[x](/u(r)l )`.
- **Exact bytes of your input:** I couldn't reproduce the input character for character, because the prompt shows the whitespace characters as plain spaces. The last two cases of your input behave as follows: with ASCII spaces, `[x]( /url  "title")` gives `/url` with a title, and `[x](< /url >` gives `%20`. Your expected output shows `%C2%A0`, so the original input must use NBSP there. With NBSP, the probes match the expected output.
- **Cases that don't produce a link:** `[x](/url U+00A0"title")` has no ASCII separator before the title, so the NBSP becomes part of the URL. The output is `href="/url%C2%A0%22title%22"`, which is consistent. In contrast, `[x](U+00A0/url U+00A0"title")` doesn't link at all and stays literal text. I take that to be existing tokenizer behavior, not something the fix introduced, but I didn't compare against the pre-fix build.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 89 s.
