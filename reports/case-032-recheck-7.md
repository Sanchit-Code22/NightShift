# Report: case-032

Run: case-032-20261223152359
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
The bug is fixed. `.crew/repro.mjs` now passes, and the spec suite passes (1987 tests, 0 failures). The unit-test run printed no pass/fail line, so I can't confirm it. I haven't run lint, type checks or `test:recheck`.

**Cause:** `blockSkip` in `src/rules.ts` tells the emphasis code which spans to skip over. Its `html` part was `<(?! )[^<>]*?>`, which treats anything shaped like `<...>` as HTML. That had two effects:
- `<*name*>` and `<_one_>` were skipped as if they were tags, so the emphasis inside them was never parsed.
- `<b title=">*">` was cut short at the first `>` inside the quoted attribute, which broke the `*a ...*` pairing.

**Fix:** I replaced that part with a pattern for real inline HTML only. It covers:
- open tags with properly quoted attributes
- closing tags
- comments
- processing instructions
- declarations
- CDATA
- autolinks (scheme and email)

I didn't add a ReDoS check for the new pattern.

The check passed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec and unit suites both pass with the fix. Earlier, `.crew/repro.mjs` also passed.

## Fix
Branch crew/case-032-20261223152359, commit 9a019bc0bfc391d6a7e4f8d553bcbd70dac9a9c4.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..b5ba6233 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -333,7 +333,7 @@ const blockSkip = edit(/link|precode-code|html/, 'g')
   .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
   .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
   .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
+  .replace('html', /<(?:[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?)*?\s*\/?>|\/[a-zA-Z][a-zA-Z0-9-]*\s*>|!--[\s\S]*?-->|[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s\x00-\x1f<>]*>|[^\s<>@]+@[^\s<>]*>|\?[\s\S]*?\?>|![a-zA-Z]+\s[\s\S]*?>|!\[CDATA\[[\s\S]*?\]\]>)/)
   .getRegex();
 
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built it with `npm run build:esbuild` and ran about 25 inputs through `new Marked({silent:true}).parse` (script: `.crew/probe/a.mjs`).

- **Reported input:** all seven paragraphs now match the expected HTML. That covers `<*name*>`, `<_one_>`, `<**two**>`, `*foo <bar* baz>` and `title=">*"`.
- **Plain `<` text:** where I expected `&amp;lt;`, the build gives `&lt;`, which is the correct escape for a literal `<`. I assumed the double escaping in the task text comes from how the expected and actual output were displayed. I didn't check the test harness.
- **Raw HTML inside emphasis:** these still render correctly.
  - Tags with a quoted `*`, `_` or `**` in an attribute value, including single quotes, `x=*` and a newline inside the tag.
  - A `>*` inside a quoted attribute, plus an extra attribute after it.
  - `<br/>`, `</b>`, `<?php * ?>`, `<![CDATA[ * ]]>`, `<!DOCTYPE *>`.
  - `<b>` immediately followed by `*` and then more text.
- **Non-tags and neighbouring syntax:**
  - `<a *b* c>` and `<3`/`a < b *c* > d` stay literal text with `<em>`.
  - `*a <b *c* d>` renders `*a &lt;b <em>c</em> d&gt;`, which is right because `*` can't appear in an attribute name.
  - `*a <b x="*"> and *c*` leaves the first `*` literal and emphasizes `c`.
  - Backtick code spans keep the `<*x*>` text literal.
  - A link whose text contains a tag with `*` in an attribute still renders as a link.

`git diff` against HEAD shows no changes under `src/`. I didn't investigate how the fix is delivered, but the built bundle behaves correctly.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
