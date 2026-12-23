# Report: case-031

Run: case-031-20261223093511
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
expected: "<p>*<em>#a</em></p>\n<p>**<em>(a)</em></p>\n<p>see *<em>[link]</em></p>\n<p>*<strong>#</strong></p>\n<p>_<em>#</em></p>\n"
actual:   "<p>*_#a_</p>\n<p>**_(a)_</p>\n<p>see *_[link]_</p>\n<p>*_<em>#</em>_</p>\n<p>_<em>#</em></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 12e52af8d2; older ones cannot be built).

## Cause
**Cause:** In `emStrong` (`src/Tokenizer.ts`), the check for whether the character before an opening delimiter counts as punctuation ignored `*` and `_`. The mid-run path already treated them as punctuation. So when an earlier unmatched `*` had been consumed as text, a following `_#a_` or `__#__` wasn't allowed to open emphasis. That is why `*_#a_` and `*__#__` stayed literal.

**Fix:** `prevPunct` now also counts `*` and `_` as punctuation (one line, `src/Tokenizer.ts` line 923).

I rebuilt with `npm run build:esbuild`. `.crew/repro.mjs` now passes and exits 0. The spec suite (1989 tests) and unit suite (243 tests) both pass with no failures. I did not run lint or the type checks.

The bug is fixed. The standalone run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0.

`.crew/repro.mjs` printed `PASS: output is as expected` and exited 0 in my earlier run. I didn't re-run it in the final run. I did not run lint or the type checks.

## Fix
Branch crew/case-031-20261223093511, commit 55271607ecf0eafef8af3013a093113457e8e2ee.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5e3f6944..32670052 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -920,7 +920,7 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (runStart < srcStart) {
       prevChar = runPrevChar;
     }
-    const prevPunct = runStart < srcStart ? runPrevPunct : !!this.rules.inline.punctuation.exec(prevChar);
+    const prevPunct = runStart < srcStart ? runPrevPunct : (prevChar === '*' || prevChar === '_' || !!this.rules.inline.punctuation.exec(prevChar));
 
     // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
     if (match[4] && prevChar.match(this.rules.other.unicodeAlphaNumeric)) return;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I ran 35 new inputs through `new Marked({silent:true}).parse` after `npm run build:esbuild`. I read each output against what CommonMark would produce. I didn't run the repo's test suite.

- **Reported inputs:** all five now give the expected output.
- **Variants I tried:** a trailing word (`*_#a_ b`), a leading word (`a *_#a_ b`), code spans, links, `**__#__` and `_**#**`. All gave the expected nesting, with the unmatched opener left as literal text.
- **Inputs that used to work:** these are unchanged: `***a***`, `**_a_**`, `__*a*__`, `*_a_*`, `_*#a*_`, `*(a*` and `* _#a_`, which still renders as a list.
- **Cases that should stay literal:** `*a_`, `_#_a` and `*_a_b` are still plain text, as expected.
- **Mismatched closers:** `*_a*_` gives `<em>_a</em>_` and `_*a_*` gives `<em>*a</em>*`, which match CommonMark.

The probe script is `.crew/probe/p.mjs`. The build rewrote the ignored files in `lib/`, which a commit leaves out.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 51 s.
