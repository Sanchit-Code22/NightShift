# Report: case-010

Run: case-010-20261223101503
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
expected: "<p>x<strong>b <em>c</em> d</strong></p>\n<p>这是<strong>加粗 <em>斜体</em> 文本</strong>。</p>\n<p>x<em>a <strong>b</strong> c</em></p>\n<p>x<strong>a <em>b</em> c*d</strong></p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
actual:   "<p>x*<em>b <em>c</em> d*</em></p>\n<p>这是*<em>加粗 <em>斜体</em> 文本*</em>。</p>\n<p>x*a <strong>b</strong> c*</p>\n<p>x**a <em>b</em> c*d**</p>\n<p>)*.<em>ab</em>*</p>\n<p>x**b <em>c</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 59386ad0d4; older ones cannot be built).

## Cause
**Cause:** In `Tokenizer.emStrong` (`src/Tokenizer.ts`), the CommonMark rule 9–10 check (skip a closer when the opener and closer lengths sum to a multiple of 3) ran for every closer once the opener could also close, such as `x**b`. It therefore skipped inner closers like the `*` in `*c*`, even though an inner `*c` opener had already used them up. The outer `**` then never closed, so the output came out as `x*<em>…`.

**Fix:** The rule-9/10 branch now applies to an opener-can-close run only when the closer is longer than the delimiters opened inside it. The change is `rLength > delimTotal - lLength`, so a closer that balances an inner opener is no longer skipped. Cases like `a*b**` and `)*.*ab**` behave as before.

**Checks:** `.crew/repro.mjs` exits 0. The spec tests (2061) and unit tests (288) all pass. I didn't run lint, type checks or `test:recheck`.

## Fix
Branch crew/case-010-20261223101503, commit 621a477155981a5546aa586d9ecc4c11802194b9.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 083abce0..fcec021c 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1104,7 +1104,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
         if (match[3] || match[4]) { // found another Left Delim
           delimTotal += rLength;
           continue;
-        } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
+        } else if (match[5] || match[6] || (openerCanClose && rLength > delimTotal - lLength)) { // either Left or Right Delim
           if (runLength % 3 && !((runLength + rLength) % 3)) { // CommonMark Emphasis Rules 9-10
             if (midRun && (match[5] || match[6])) {
               // A delimiter that can also open and cannot close this run

```

## Second opinion
Verdict: BROKEN

The fix breaks on inputs where the closing `**` falls inside an unmatched `*` span.

The six cases from the report now give the expected HTML. I also ran about 30 variants, and most were fine. These included nested `*` and `**`, `_` and `__`, CJK text, `***x***`, `**foo*` and `*foo**`.

Two inputs gave wrong HTML (probe script: `.crew/probe/a.mjs`):

- **`**a *b** c*`** gives `<p><em><em>a <em>b</em></em> c</em></p>`. CommonMark gives `<p><strong>a *b</strong> c*</p>`. The `**` is dropped and the output is nested `<em>` tags with no `<strong>`.
- **`*a **b* c**`** gives `<p><em>a <em><em>b</em> c</em></em></p>`. This one is not CommonMark-conformant either, and again has doubled `<em>` where a `<strong>` or literal `*` belongs.

I didn't check whether these two also failed before the fix. `git status` showed no uncommitted changes, so the fix is already committed.

VERDICT: BROKEN — `**a *b** c*` and `*a **b* c**`

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 80 s.
