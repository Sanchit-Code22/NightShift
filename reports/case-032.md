# Report: case-032

Run: case-032-20261222184824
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
expected: "<p>Replace &lt;<em>name</em>&gt; with your name.</p>\n<p>Pick &lt;<em>one</em>&gt; or &lt;<strong>two</strong>&gt;.</p>\n<p><em>foo &lt;bar</em> baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a <b title=\">*\"></em></p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
actual:   "<p>Replace &lt;*name*&gt; with your name.</p>\n<p>Pick &lt;_one_&gt; or &lt;**two**&gt;.</p>\n<p>*foo &lt;bar* baz&gt;</p>\n<p><em>a <b x=\"*\"></em></p>\n<p><em>a &lt;b title=&quot;&gt;</em>&quot;&gt;*</p>\n<p><em>a <a href=\"http://x.y/*z\">http://x.y/*z</a></em></p>\n<p><em>a <!-- * --></em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 4c6595129b; older ones cannot be built).

## Cause
I fixed the bug in `src/rules.ts`: the repro now passes.

**Cause:** before looking for emphasis, the lexer hides links, code spans and HTML so their `*` and `_` are ignored. The HTML pattern, `<(?! )[^<>]*?>`, treated almost any `<...>` as HTML. So `<*name*>` and `<bar* baz>` were hidden and their delimiters never became emphasis. It also stopped at the first `>`, which split `<b title=">*">` partway through an attribute.

**Fix:** `blockSkip` now hides only what the inline `tag` and `autolink` rules would themselves accept, including comments and the other HTML forms. It reuses those two patterns, and I moved it below their definitions.

**Checks:**
- The esbuild build and `node .crew/repro.mjs` pass.
- All 1987 spec tests pass, the unit tests pass, and ESLint is clean on `src/rules.ts`.
- I didn't run the type, UMD/CJS or docs parts of the full `npm test`.
- I added no test fixtures, since you asked me not to change test files.

**Performance trade-off:** input with thousands of unclosed `<!--`, `<?`, `<![CDATA[` or `<!a` after a `*` now takes about twice as long. With 20,000 repeats, times went from about 160–280 ms to 310–520 ms. This input was already slow before the change, and `<!--` and the others without a leading `*` stay near 0 ms.

**Separate issue, not changed:** the compiled autolink pattern has lost the `^` from the characters allowed before the `@` in an email address. The `edit()` helper appears to strip it as if it were a start-of-line anchor. The new mask reuses that pattern, so the two stay consistent.

I ran `npm run test:unit && npm run build:esbuild && npm run build:esbuild` on its own and it exited 0, with all 242 unit tests passing and none failing. Nothing has changed since my previous answer, so it still stands.

## Fix
Branch crew/case-032-20261222184824, commit fbb44bcefc150f06e1afa4264731512e8f8cd0c0.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 77c160c0..1c66f39f 100644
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
@@ -474,6 +466,17 @@ const tag = edit(
   .replace('attribute', /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/)
   .getRegex();
 
+// sequences em should skip over [title](link), `code`, <html>, <autolink>
+// Only what inline.tag or inline.autolink would accept is skipped: any other
+// `<...>` is plain text, so its delimiters still count.
+const blockSkip = edit(/link|precode-code|autolink|html/, 'g')
+  .replace('link', /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/)
+  .replace('precode-', supportsLookbehind ? '(?<!`)()' : '(^^|[^`])')
+  .replace('code', /(?<b>`+)[^`]+\k<b>(?!`)/)
+  .replace('autolink', autolink)
+  .replace('html', tag)
+  .getRegex();
+
 // One matched pair of brackets, holding no bracket of its own.
 const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
 // CommonMark lets the brackets in a link label nest to any depth, which a regex

```

## Second opinion
Verdict: BROKEN

The reported case is fixed, but one similar input still shows the same bug: an invalid `<...>` swallows its `*` when a backslash-escaped quote is inside it. It's a narrow case, and the output is the same before and after the fix, so it isn't a regression.

**What passes**
- The build and `.crew/repro.mjs` pass.
- Spec tests (1987/1987) and unit tests (242/242) pass.

**Remaining gap**
- Input: `*a <b c=\"*>*`
- Actual: `<p><em>a &lt;b c=&quot;*&gt;</em></p>`
- commonmark.js gives: `<p><em>a &lt;b c=&quot;</em>&gt;*</p>`
- Likely cause, from reading the code: `#maskSrc` in `src/Lexer.ts` replaces `\"` with `++` before `blockSkip` runs. The text then looks like a valid unquoted attribute value, so the new `tag` pattern skips it.

**Other behaviour changes (I don't count these as failures)**
- `*a <!X*>*` now gives `<em>a &lt;!X</em>&gt;*`. commonmark.js treats `<!X*>` as raw HTML, which neither the old nor the new build does. The old build did put the emphasis in the same place as commonmark.js. The cause is that marked's `tag` rule needs a space after the declaration name.
- `~~a <~~> b~~` now closes the strikethrough at the `~~` inside `<~~>`. This follows from `<~~>` not being a tag; I had no GFM reference parser to confirm it.
- Invalid `<...>` containing delimiters now produces emphasis under `breaks` and `pedantic` too, matching the default mode.

**Speed:** I saw no new slowdown pattern on repeated unterminated `<!--`, `<?`, `<!a ` or `<![CDATA[`. At 8,000 repeats these took about 1.7–1.9 times as long as before (for example 49 ms to 93 ms), from one timing run each.

My scripts are `.crew/probe/diff.mjs` and `.crew/probe/time.mjs`. `diff.mjs` also wrote a copy of the pre-fix source and its build to `.crew/probe/old/`, and the timing section in `diff.mjs` is invalid, so use `time.mjs`. The build command rewrote the ignored files in `lib/`.

VERDICT: BROKEN — `*a <b c=\"*>*` (same output as before the fix; only this backslash-escape case)

No further check is ne

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 145 s.
