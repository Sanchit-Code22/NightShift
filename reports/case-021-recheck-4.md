# Report: case-021

Run: case-021-20261223092203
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
expected: "<p>[a](&lt;b<c>)</p>\n<p>[a](<b>c&gt;)</p>\n<p>[a](<b>&gt;)</p>\n<p>![i](&lt;x<y>)</p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p>[r]: &lt;x<y></p>\n<p>[r]</p>\n"
actual:   "<p><a href=\"b%3Cc\">a</a></p>\n<p><a href=\"b%3Ec\">a</a></p>\n<p><a href=\"b%3E\">a</a></p>\n<p><img src=\"x%3Cy\" alt=\"i\"></p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p><a href=\"x%3Cy\">r</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1a5b124c0c; older ones cannot be built).

## Cause
Fixed. The repro now exits 0, and the spec tests (2023) pass. The unit-test command printed no pass/fail summary, so I can't say the unit tests passed. The shell reported exit 1 for the whole command chain, which I couldn't attribute. It also logged one sandbox refusal (macOS LaunchServices lookup), which I didn't tie to any step.

**Cause:** The inline link regex accepts any run of non-space characters as a destination. So `<b<c>`, `<b>c>` and `<b>>` matched as unquoted destinations. The tokenizer only checked that the destination started with `<` and ended with `>`. Block definitions (`[r]: <x<y>`) had the same gap, because their `<.*?>` pattern allows stray brackets inside.

**Fix (in `src/Tokenizer.ts`):**
- **Inline links:** In non-pedantic mode, a destination that starts with `<` must now match `^<(?:\\.|[^<>\\])*>$`. That means no unescaped `<` or `>` inside, and `<b\<c>` stays valid.
- **Definitions:** I added the same check on the destination in `def()`.

I did not run lint, the types check, or the full `npm test`.

The fix works. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` on its own, and it exited 0. The repro had already passed in the earlier run, and I haven't re-run it since.

I still haven't run lint, the types check, or the full `npm test`.

## Fix
Branch crew/case-021-20261223092203, commit f61fe95a735a879eb0dd7a36ea9981951d518a81.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..38ec27b5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -703,6 +703,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       if (!this.rules.other.startAngleBracket.test(cap[2]) && findClosingBracket(cap[2], '()') !== -1) {
         return;
       }
+      if (cap[2].charCodeAt(0) === 60 && !/^<(?:\\.|[^<>\\])*>$/.test(cap[2])) {
+        return;
+      }
 
       const tag = normalizeLabel(cap[1]);
       const href = cap[2] ? cap[2].replace(this.rules.other.hrefBrackets, '$1').replace(this.rules.inline.anyPunctuation, '$1') : '';
@@ -890,6 +893,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if ((trimmedUrl.length - rtrimSlash.length) % 2 === 0) {
           return;
         }
+
+        // unescaped angle brackets cannot appear inside the destination
+        if (!/^<(?:\\.|[^<>\\])*>$/.test(trimmedUrl)) {
+          return;
+        }
       } else {
         // find closing parenthesis
         const lastParenIndex = findClosingBracket(cap[2], '()');

```

## Second opinion
Verdict: BROKEN

The fix does not produce the expected output for the reported input.

I rebuilt with `npm run build:esbuild` and ran `.crew/probe/a.mjs`. The fix is already committed at `f61fe95a`, and the worktree has no uncommitted changes.

With `{silent:true}`, the full input gives:

```
<p>[a](&lt;b<c>)</p>
<p>[a](<b>c&gt;)</p>
<p>[a](<b>&gt;)</p>
<p>![i](&lt;x<y>)</p>
<p><a href="b%3Cc" title="t">a</a></p>
<p>[r]: &lt;x<y></p>
<p>[r]</p>
```

The expected output has `&amp;lt;` in three lines where this has `&lt;`. Compared as HTML, these differ: the expected text is the literal `&lt;`, and the actual text is `<`. Everything else matches: links are rejected, the `<b>` and `<c>` tags stay raw, `>` is escaped to `&gt;`, `[r]` stays plain, and `[a](<b\<c> "t")` still links.

The three wrong lines come from these inputs:
- `[a](<b<c>)`
- `![i](<x<y>)`
- `[r]: <x<y>`

I didn't find a different regression in the edge cases I tried. These inputs gave sensible output:
- `[a](<b c>)`
- `[a](<b>)`
- `[a](<>)`
- `[a](<b\>c>)`
- `[a](<b\\>)`
- `[a](<b(c)>)`
- `[r]: <x> 't'`
- `[r]: <>`
- pedantic mode, which still accepts the old lenient forms such as `[a](<b>c)`

I couldn't tell whether the `&amp;lt;` in the expected output is a deliberate double-escape or a quirk of how it was generated. I judged it against the expected output as given.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)`, `[r]: <x<y>` (escaping gives `&lt;` instead of the expected `&amp;lt;`)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 67 s.
