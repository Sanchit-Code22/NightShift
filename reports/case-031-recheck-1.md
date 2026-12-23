# Report: case-031

Run: case-031-20261222231700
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
**Cause:** In `emStrong`, the opener check treats the previous character as punctuation using the `punctuation` regex. That regex deliberately excludes `*` and `_`. So in `*_#a_`, the `_` opener followed by punctuation (`#`) and preceded by `*` was not seen as left-flanking. CommonMark counts `*` and `_` as punctuation, so the opener was wrongly rejected.

**Fix:** In `src/Tokenizer.ts` (`emStrong`, the `prevPunct` computation), I made the non-run branch also count a previous `*` or `_` as punctuation. The run branch already did this.

**Checks:** After `npm run build:esbuild`, `.crew/repro.mjs` passes and exits 0. The spec suite (1989 tests) and unit tests (243) all pass. I didn't run lint or the type checks.

The fix holds. I re-ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one chained command. It exited 0, so the build, the spec suite, the unit tests and the repro all passed.

## Fix
Branch crew/case-031-20261222231700, commit 46705aeb31d0cc02ba6216109a5b91d81fd57f42.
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

The fix held against every new input I tried. I built with `npm run build:esbuild` and ran 29 inputs through `.crew/probe/a.mjs` with `{silent:true}`. I didn't change any other file.

- **Reported cases:** all five now give the expected output.
- **Similar inputs:** these also behave as CommonMark says they should.
  - `*_a_` gives `*<em>a</em>`.
  - `**_a_` gives `**<em>a</em>`.
  - `*__a__` gives `*<strong>a</strong>`.
  - `**__#__` gives `**<strong>#</strong>`.
  - `__*#*` gives `__<em>#</em>`.
  - `*_[a](b)_` gives `*<em><a href="b">a</a></em>`.
  - `*_`c`_` gives `*<em><code>c</code></em>`.
- **Inputs that used to work:** these still work.
  - `_*#*_` gives nested `<em>` tags.
  - `*_#a_*` gives nested `<em>` tags.
  - `_#a_` gives `<em>#a</em>`.
  - `*(a)*` gives `<em>(a)</em>`.
- **Cases where `_` must not close:** the output stays plain text, as it should.
  - `*_a_b` stays `*_a_b`.
  - `*_ #_` stays `*_ #_`.
- **Mismatched delimiters:** `_*_#a_` gives `<em>*</em>#a_`, `*_a*_` gives `<em>_a</em>_`, and `__*a_` gives `_<em>*a</em>`. My own reading of the CommonMark delimiter-run rules matches the first and third. I did not run a reference parser, so `*_a*_` is unconfirmed.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 48 s.
