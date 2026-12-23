# Report: case-032

Run: case-032-20261223082255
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
expected: "<p>Replace &lt;<em>name</em>&gt; with your name.</p>\n<p>Pick &lt;<em>one</em>&gt; or &lt;<strong>two</strong>&gt;.</p>\n<p><em>foo &lt;bar</em> baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a <b title=\">*\"></em></p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
actual:   "<p>Replace &lt;*name*&gt; with your name.</p>\n<p>Pick &lt;_one_&gt; or &lt;**two**&gt;.</p>\n<p>*foo &lt;bar* baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a &lt;b title=&quot;&gt;</em>&quot;&gt;*</p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4c6595129b; older ones cannot be built).

## Cause
The repro now passes, and so do the existing tests: 1987 spec tests and 242 unit tests, with none failing. I didn't run lint, the type checks or `npm run test:recheck`.

**Cause:** the `blockSkip` regex in `src/rules.ts` is what keeps emphasis delimiters out of inline HTML. Its `html` alternative was `<(?! )[^<>]*?>`, which treated anything between `<` and `>` as a tag. That hid the `*` and `_` delimiters in text like `<*name*>`, `<_one_>` and `<bar* baz>`. It also stopped at the `>` inside the quoted attribute in `<b title=">*">`.

**Fix:** I replaced that alternative with one that only matches real inline HTML:
- open tags, with quoted and unquoted attributes
- closing tags
- comments, processing instructions, declarations and CDATA
- URI and email autolinks

I did not run `npm run test:recheck`, so the new regex hasn't been checked for backtracking.

I re-ran the full chain as one command: `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs`. It exited 0, so the build, the spec tests, the unit tests and the repro all pass with the fix. I didn't run lint, the type checks or `npm run test:recheck`.

## Fix
Branch crew/case-032-20261223082255, commit 56aa39449a99a9ac4ced5c1f984a847d6755b48c.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..fbc2a69f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -333,7 +333,7 @@ const blockSkip = edit(/link|precode-code|html/, 'g')
   .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
   .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
   .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
+  .replace('html', /<(?:[a-zA-Z][\w-]*(?:\s+[a-zA-Z_:][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>|\/[a-zA-Z][\w-]*\s*>|!--[\s\S]*?-->|\?[\s\S]*?\?>|![a-zA-Z][^>]*>|!\[CDATA\[[\s\S]*?\]\]>|[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*>|[a-zA-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*>)/)
   .getRegex();
 
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 28 new and similar inputs through `.crew/probe/a.mjs`.

- **Reported cases:** all seven now give the expected output. The `<*name*>`, `<_one_>`, `<**two**>` and `*foo <bar* baz>` cases are fixed. The `title=">*"` attribute case is fixed too.
- **Similar inputs that still work:**
  - Tags with `*` or `_` inside attribute values: `<b x="*">`, `<b x='>*'>`, `<b c=d>`, `<a href='x*'>`.
  - Multi-line tags.
  - Self-closing tags, and `**` or `_` delimiters inside `title` values.
  - Other raw-HTML forms: `<?php * ?>`, `<![CDATA[ * ]]>`, `<!DOCTYPE *>`, comments and autolinks.
  - Code spans containing a fake tag.
  - Link text: `[x <b title=">]">](u)` leaves the link unparsed.
- **Malformed or unterminated tags:** `*a <b x="*>*`, `*a </b *>*`, `<<*a*>` and `<*a*` fall back to text with correct emphasis. I judged this by CommonMark flanking rules, not against a reference parser.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 59 s.
