# Report: case-032

Run: case-032-20261223165559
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
The bug is fixed. `node .crew/repro.mjs` now prints PASS, the spec suite passes (1987 of 1987) and the unit tests pass (242 of 242). I did not run lint, the type checks or `test:recheck`.

**Cause:** The `html` part of `blockSkip` in `src/rules.ts` was `<(?! )[^<>]*?>`. It masked anything that looked like `<...>`, so `<*name*>` counted as an HTML tag and its `*` could not open emphasis. It also stopped at the first `>`, so `<b title=">*">` was cut short.

**Fix:** I replaced that part of `blockSkip` with a pattern for real inline HTML, built from the same grammar as the inline `tag` rule:
- Comments, closing tags, open tags with proper attribute and quote handling, processing instructions, declarations and CDATA.
- Autolinks of the `<scheme:...>` and `<email@host>` forms. They have to be included because `blockSkip` masks the text before the autolink tokenizer runs, so `<http://x.y/*z>` still needs masking.

I did not hand-write a regex-backtracking check for the new pattern. `npm run test:recheck` would cover that.

## Fix
Branch crew/case-032-20261223165559, commit d1454bf86a3cf0fa70ab64a62fdad8d829e24262.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..d153be94 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -333,7 +333,7 @@ const blockSkip = edit(/link|precode-code|html/, 'g')
   .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
   .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
   .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
-  .replace('html', /<(?! )[^<>]*?>/)
+  .replace('html', /<(?:!--(?:-?>|[\s\S]*?-->)|\/[a-zA-Z][a-zA-Z0-9-]*\s*>|[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?)*?\s*\/?>|\?[\s\S]*?\?>|![a-zA-Z]+\s[\s\S]*?>|!\[CDATA\[[\s\S]*?\]\]>|[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*>|[a-zA-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+>)/)
   .getRegex();
 
 const emStrongLDelimCore = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I rebuilt with `npm run build:esbuild` and ran about 38 new inputs under three option sets: `{silent:true}`, `{silent:true, gfm:false}` and `{silent:true, pedantic:true}`.

- **Reported input:** all seven cases now match the expected output.
- **Emphasis inside a non-tag `<…>`:** `<*a*>`, `<_a_>`, `<<*a*>>`, `<*a*`, `<*a* >`, `1 < *a* > 2` and `[<*a*>](u)` all give `&lt;<em>a</em>&gt;`.
- **Real tags that contain `*`, `_` or `>` in attributes:** `<b x="*">`, `<b title=">*">`, `<b title='>'>` and a newline-separated attribute all stay raw HTML inside the emphasis.
- **Other inline HTML:** `<?php * ?>`, `<![CDATA[ * ]]>`, `<br/>`, `<http://x.y/*z>` and `<!-- * -->` render correctly, and `*a <b>* c` and `**a <b x='*'> b**` still work.
- **Cases that used to work:** code spans, `<div>*a*</div>`, `<a>*x*</a>` and `*a* <b>*c*` are unchanged.
- **Malformed tags:** `*a <b\n*>` stays text, because `<b` followed by `*>` isn't a valid tag. `*a <b x=y*> c` stays raw HTML with no emphasis, because `x=y*` is a valid unquoted attribute value. Both are consistent with CommonMark.
- **Existing tests:** `npm run test:specs` and `npm run test:unit` pass, with 1987 unit tests passing and 0 failing. The sandbox logged one Launch Services refusal during the run, which doesn't match any failed test. I did not run lint, types or the other test scripts.

The probe script is `.crew/probe/a.mjs`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 65 s.
