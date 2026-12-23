# Report: case-021

Run: case-021-20261223103607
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
Fixed: the repro passes (exit 0), and the spec and unit tests all pass.

**Cause:** The inline link regex has a fallback that matches an unbracketed destination (`[^ \t\n…]+`). That fallback happily matched `<b<c>`, `<b>c>` and `<b>>`. The `def` regex (`<.*?>`) likewise accepted `<x<y>`. Neither the tokenizer nor the regex rejected a bracketed destination containing an unescaped `<` or `>`. CommonMark forbids that.

**Fix (`src/Tokenizer.ts`, non-pedantic only):**
- **`link()`:** when the destination is wrapped in `<…>`, the tokenizer now returns no match if the inside has an unescaped `<` or `>`. Escaped ones such as `<b\<c>` still work.
- **`def()`:** the same check applies to a bracketed destination. The `[r]: <x<y>` definition is rejected, so `[r]` stays plain text.

I only ran `test:specs` and `test:unit`. I didn't run lint, types or recheck, and I didn't re-run the regexes through recheck.

The bug is fixed. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 when run on its own. The earlier run of `node .crew/repro.mjs` printed "PASS: output is as expected".

I didn't run lint, the type check or `test:recheck`.

**Cause:** the inline link regex has a fallback that matches an unbracketed destination. It accepted `<b<c>`, `<b>c>` and `<b>>` as ordinary links. The definition regex accepted `<x<y>` too. Neither check rejected an unescaped `<` or `>` inside a `<…>` destination, which CommonMark forbids.

## Fix
Branch crew/case-021-20261223103607, commit bdd2f04c857df2a0e30174039ec2441ff900b30e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..9c218d19 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -703,6 +703,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       if (!this.rules.other.startAngleBracket.test(cap[2]) && findClosingBracket(cap[2], '()') !== -1) {
         return;
       }
+      if (cap[2].charCodeAt(0) === 60 && !/^(?:\\[\s\S]|[^<>\\])*$/.test(cap[2].slice(1, -1))) {
+        return;
+      }
 
       const tag = normalizeLabel(cap[1]);
       const href = cap[2] ? cap[2].replace(this.rules.other.hrefBrackets, '$1').replace(this.rules.inline.anyPunctuation, '$1') : '';
@@ -890,6 +893,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if ((trimmedUrl.length - rtrimSlash.length) % 2 === 0) {
           return;
         }
+
+        // unescaped angle brackets are not allowed inside
+        if (!/^(?:\\[\s\S]|[^<>\\])*$/.test(trimmedUrl.slice(1, -1))) {
+          return;
+        }
       } else {
         // find closing parenthesis
         const lastParenIndex = findClosingBracket(cap[2], '()');

```

## Second opinion
Verdict: BROKEN

The fix doesn't match the expected output on the reported input. Two of the seven blocks differ, and I found no other regressions.

The output differs from the expected output in the escaping of the leading `<`:

| Input | Expected | Actual |
|---|---|---|
| `[a](<b<c>)` | `<p>[a](&amp;lt;b<c>)</p>` | `<p>[a](&lt;b<c>)</p>` |
| `![i](<x<y>)` | `<p>![i](&amp;lt;x<y>)</p>` | `<p>![i](&lt;x<y>)</p>` |
| `[r]: <x<y>` | `<p>[r]: &amp;lt;x<y></p>` | `<p>[r]: &lt;x<y></p>` |

The other four blocks in the reported input match: `[a](<b>c>)`, `[a](<b>>)`, `[a](<b\<c> "t")` and `[r]`.

Compared as HTML, the expected text is the literal characters `&lt;`, and the actual text is `<`. The expected output looks double-escaped, which is odd. I did not check whether the comparison step or the repo's own tests normalize this. If the expected output is really what the task wants, the fix is wrong on these three inputs.

Other inputs I tried gave sensible results. All of these ran with `{"silent":true}`:
- Valid angle-bracket destinations, including ones with spaces, parentheses or an empty `<>`, still produce links.
- `<b\>c>` still produces a link.
- `[a](<<b>)` and `[a](<b<c> "t")` stay plain text.
- A bad definition (`[r]: <x<y> "t"`) stays plain text.
- A valid definition (`[r]: <x y>`) still resolves.
- Links with the destination and title on separate lines still work.

I didn't run the repo's test suite. The probe script is `.crew/probe/p.mjs`, and I changed nothing else.

VERDICT: BROKEN — `[a](<b<c>)`, `![i](<x<y>)` and `[r]: <x<y>` give `&lt;` where the expected output has `&amp;lt;`.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 61 s.
