# Report: case-013

Run: case-013-20261223063834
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
x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><img src=\"/url\" alt=\"x\"></p>\n<hr>\n<p><a href=\"/url\">x</a></p>\n<p><a href=\"%C2%A0/url%C2%A0\" title=\"title\">x</a></p>\n<p><a href=\"/url\" title=\"title\">x</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c732dd2221; older ones cannot be built).

## Cause
Repro passes, and the spec and unit tests pass (unit: 2053 pass, 0 fail).

**Cause:** The link tokenizer in `src/Tokenizer.ts` used JavaScript's `String.prototype.trim()` on link destinations. That also strips Unicode whitespace such as NBSP, U+1680, U+2003, U+2028, U+2029, U+202F, U+3000 and U+FEFF. CommonMark only allows space, tab and newline around a destination, so those characters were being dropped.

**Fix:** I added a `trimLinkSpace` helper that trims only `[ \t\n]`. It replaces the three `.trim()` calls in the `link` method, which cover `trimmedUrl`, `cap[0]` and `href`.

I ran the repro, `npm run test:specs` and `npm run test:unit`. I did not run lint, the types check or the rest of `npm test`.

The build, spec tests and unit tests now pass when run as one command (`npm run build:esbuild && npm run test:specs && npm run test:unit`, exit 0).

The cause and fix are the same as in my earlier answer. The link tokenizer used JavaScript's `.trim()`, which also strips NBSP and other Unicode whitespace, so I swapped in a trim limited to space, tab and newline.

I did not run lint or the types check.

## Fix
Branch crew/case-013-20261223063834, commit 48f3b27365c75cb5747e572c5e8f3ae57828bc11.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3b2cc1ea..a456859a 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -160,6 +160,11 @@ function isLabelEndInsideToken(src: string, label: string, labelStart: number, r
 /**
  * Tokenizer
  */
+// CommonMark link whitespace is only space, tab and newline (not NBSP etc.)
+function trimLinkSpace(str: string) {
+  return str.replace(/^[ \t\n]+|[ \t\n]+$/g, '');
+}
+
 export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
   options: MarkedOptions<ParserOutput, RendererOutput>;
   rules!: Rules; // set by the lexer
@@ -937,7 +942,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         return;
       }
 
-      const trimmedUrl = cap[2].trim();
+      const trimmedUrl = trimLinkSpace(cap[2]);
       if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // commonmark requires matching angle brackets
         if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
@@ -961,7 +966,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const start = cap[0].indexOf('!') === 0 ? 5 : 4;
           const linkLen = start + cap[1].length + lastParenIndex;
           cap[2] = cap[2].substring(0, lastParenIndex);
-          cap[0] = cap[0].substring(0, linkLen).trim();
+          cap[0] = trimLinkSpace(cap[0].substring(0, linkLen));
           cap[3] = '';
         }
       }
@@ -985,7 +990,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         title = cap[3] ? cap[3].slice(1, -1) : '';
       }
 
-      href = href.trim();
+      href = trimLinkSpace(href);
       if (this.rules.other.startAngleBracket.test(href)) {
         if (this.options.pedantic && !(this.rules.other.endAngleBracket.test(trimmedUrl))) {
           // pedantic allows starting angle bracket without ending angle bracket

```

## Second opinion
Verdict: COULD_NOT_CHECK

The second opinion could not check this fix, because the Tirion call failed. Nobody tried to break the fix with new inputs, so it gets 0 of 15 points for this part.

exit 1: warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `npm run test:specs && npm run test:unit && npm run test:lint` still fails, continue it in the session 

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 89 s.
