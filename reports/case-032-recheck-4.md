# Report: case-032

Run: case-032-20261223093602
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
**Cause:** `blockSkip` in `src/rules.ts` is the regex that makes emphasis parsing skip over inline HTML. Its HTML branch was `<(?! )[^<>]*?>`, which matched anything shaped like `<...>`. So `<*name*>` and `<bar* baz>` were treated as tags, and the `*`/`_` inside them could never open or close emphasis. It also stopped at the first `>`, so `<b title=">*">` was cut short.

**Fix:** I moved `blockSkip` below the `tag` and `autolink` definitions in `src/rules.ts` and rebuilt its HTML branch from those two. It now skips only real tags (quoted attribute values may contain `>`), comments, processing instructions, declarations, CDATA and autolinks.

After `npm run build:esbuild`, `node .crew/repro.mjs` passes and exits 0. The spec suite (1987 tests) and the unit suite (242 tests) also pass. I didn't run lint, the type checks or `test:recheck`; the regex is built from the existing `tag` and `autolink` sources, but I haven't checked it for ReDoS.

I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own. It exited 0, so the build, the spec suite and the unit suite all pass with the fix. The repro test (`node .crew/repro.mjs`) already passed in the earlier run.

## Fix
Branch crew/case-032-20261223093602, commit 5d3abccb8fe55027ac505a4d8c6707d8faee3e98.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..28de580f 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -328,14 +328,6 @@ const _punctuationGfmStrongEm = /(?!~)[\p{P}\p{S}]/u;
 const _punctuationOrSpaceGfmStrongEm = /(?!~)[\s\p{P}\p{S}]/u;
 const _notPunctuationOrSpaceGfmStrongEm = /(?:[^\s\p{P}\p{S}]|~)/u;
 
-// sequences em should skip over [title](link), `code`, <html>
-const blockSkip = edit(/link|precode-code|html/, 'g')
-  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
-  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
-  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
-  .getRegex();
-
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
 
 const emStrongLDelim = edit(emStrongLDelimCore, 'u')
@@ -474,6 +466,14 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// sequences em should skip over [title](link), `code`, <html> (real tags, comments, autolinks)
+const blockSkip = edit(/link|precode-code|html/, 'g')
+  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
+  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
+  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
+  .replace('html', tag.source.replace(/(^|\|)\^/g, '$1') + '|' + autolink.source.slice(1))
+  .getRegex();
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. After `npm run build:esbuild`, all 7 inputs from the report now give the expected output.

I also ran 23 other inputs (`.crew/probe/p.mjs`) and found nothing wrong:
- **Angle-bracket text:** `<*a*>`, `<_a_ b>`, `x <*a*> <*b*>`, and `1 < 2 and *c* > 3` render the emphasis correctly.
- **Quoted attributes and tag variants:**
  - Quoted `*` inside an attribute, with single quotes, double quotes, and an unquoted `x=y*`, stays inside the tag.
  - A newline inside the tag, `**` and `_` delimiters, and `<b/>` also work.
  - So do multiple attributes (`<b c d="*" e>`) and a trailing `>` after the tag.
- **Other inline constructs:** autolinks (`<mailto:x@y.z*>`, `<x@y.z>`), `<?php * ?>`, CDATA, `<!DOCTYPE * >` and comments are each treated as one unit.
- **Invalid tag:** `*a </b *>*` is not a valid closing tag, so it is escaped as text, which matches the CommonMark spec.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 66 s.
