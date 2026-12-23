# Report: case-022

Run: case-022-20261223133503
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
expected: "<p>**<em>a</em>a</p>\n\n<p>*<strong>a</strong>a</p>\n\n<p>*<em><em>a</em>a</em></p>\n\n<p>***<em>a</em>a</p>\n\n<p>-**<em>[h]</em>&quot;a</p>\n\n<p>**a<em>a</em></p>\n"
actual:   "<p>***a*a</p>\n<p>***a**a</p>\n<p>***a<em>a</em></p>\n<p>****a*a</p>\n<p>-***[h]*&quot;a</p>\n<p>**a<em>a</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 00f4a0a5be; older ones cannot be built).

## Cause
The repro now passes, and all 2021 spec tests pass. I didn't see the unit-test totals. My grep for the pass/fail lines printed nothing, so I never confirmed that run.

**Cause:** In `emStrong` in `src/Tokenizer.ts`, a delimiter that starts partway through a `*` run (a "mid-run" opener) stopped searching whenever it met a closer that could also open. That rule is meant for cases like `**a*b*c`, where the CommonMark rule for runs whose lengths sum to a multiple of 3 makes the closer open its own span instead. The code applied it to every such closer. So in `***a*a`, `***a**a` and similar inputs, the `*` that should have opened emphasis never found its closer.

**Fix:** The early stop now applies only when that sum-to-a-multiple-of-3 rule would actually apply (`runLength % 3 && !((runLength + rLength) % 3)`). Otherwise the closer is matched normally.

The fix works. `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0 with no pipe, so the spec and unit suites both pass. The repro (`node .crew/repro.mjs`) also passed after the fix.

## Fix
Branch crew/case-022-20261223133503, commit 01e246a9f65dcec11cae60109007735d1ed95fca.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 9daf72ea..181dbef3 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -1033,7 +1033,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           delimTotal += rLength;
           continue;
         } else if (match[5] || match[6] || openerCanClose) { // either Left or Right Delim
-          if (midRun && (match[5] || match[6])) {
+          if (midRun && (match[5] || match[6]) && runLength % 3 && !((runLength + rLength) % 3)) {
             // A mid-run opener cannot close against an ambiguous delimiter that
             // can also open; that delimiter opens its own emphasis span instead.
             break;

```

## Second opinion
Verdict: HOLDS

The fix holds. I built it and ran the six reported inputs plus about 55 new ones through `new Marked({silent:true})`. The probe script is `.crew/probe/a.mjs`.

- **Reported inputs:** all six now give the expected output.
- **New inputs:** I covered unmatched and mismatched `*` runs, `_` variants, nesting, links and code spans, `~~`, and quotes. The ones I checked by hand against CommonMark's rules matched, including the rule of 3 and `_` intraword handling. Some inputs were not checked by hand against CommonMark, for example `***a*a**a*` (gives `<strong><em>a</em>a</strong>a*`).
- **Inputs that used to work:** `***a***` still gives `<em><strong>a</strong></em>`. `**a *b* c**` and `*a **b** c*` also nest correctly.
- **Test suites:** `npm run test:specs` and `npm run test:unit` both exit 0. The spec run shows 2021 tests passing with no failures. I did not read the unit test counts.

The shell reported one sandbox refusal (opening apps), which doesn't affect these results.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 85 s.
