# Report: case-013

Run: case-013-20261223075728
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
The bug is fixed. `.crew/repro.mjs` now prints PASS and exits 0 when run directly. The unit tests pass (2053 of 2053). `npm run test:specs` printed only its summary, which showed 0 failures. I didn't run lint, type checks, or the full `npm test`.

**Cause:** `_Tokenizer.link` in `src/Tokenizer.ts` used `String.prototype.trim()` on the link destination. `trim()` also strips Unicode whitespace such as NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. CommonMark only allows ASCII space, tab and newline around the destination, so those characters were removed from the URL instead of being percent-encoded into it.

**Fix:** I replaced the three `trim()` calls in `link()` with a regex that strips only ASCII space, tab and newline: `replace(/^[ \t\n]+|[ \t\n]+$/g, '')`. The calls were on `trimmedUrl`, on the truncated `cap[0]`, and on `href`.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` passed as one command with exit code 0. I didn't run lint or the type check.

The cause was in `src/Tokenizer.ts`. `String.prototype.trim()` in the link tokenizer also stripped Unicode whitespace such as NBSP and U+3000 from link destinations. I replaced it with a regex that strips only ASCII space, tab and newline.

## Fix
Branch crew/case-013-20261223075728, commit e98ef54122a7a59c2253a066a1307adc232b18ad.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..e78186ad 100644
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
@@ -961,7 +961,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const start = cap[0].indexOf('!') === 0 ? 5 : 4;
           const linkLen = start + cap[1].length + lastParenIndex;
           cap[2] = cap[2].substring(0, lastParenIndex);
-          cap[0] = cap[0].substring(0, linkLen).trim();
+          cap[0] = cap[0].substring(0, linkLen).replace(/^[ \t\n]+|[ \t\n]+$/g, '');
           cap[3] = '';
         }
       }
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

The fix held against every new input I tried, and I found no wrong output.

I built with `npm run build:esbuild` and ran two probe scripts, `.crew/probe/p.mjs` and `.crew/probe/q.mjs`. I didn't run the full original input as one document. I rebuilt `lib/` several times, and the final build is from HEAD.

What I tried, all giving the spec-correct result:
- **Ordinary whitespace:** space, tab and newline around the destination are trimmed, for both links and images.
- **Unicode whitespace:** NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF are kept and percent-encoded, as the expected output requires. This holds at the start, the end and both sides, for links and images.
- **Angle brackets:** `<>`, and `<NBSP/url NBSP> "t"`, which gives `%C2%A0/url%C2%A0` with the title. An ordinary-space `< /url >` gives `%20/url%20`.
- **Empty and odd destinations:** `[x]()`, `[x]( )`, `[x](NBSP)`, and `/url\ ` with a trailing backslash.
- **Titles:** NBSP, then a space, then `"title"` gives a link with the title. Single-quoted and parenthesised titles work too.

Two edge cases look odd, but the pre-fix build gives the same output for both, so the fix didn't cause them:
- `[x](/url NBSP"t")` is read as one destination, which matches the spec.
- `[x](/url NBSP space"t")` stays plain text.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
