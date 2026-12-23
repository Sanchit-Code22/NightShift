# Report: case-031

Run: case-031-20261223070816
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
Specs and unit tests pass: the unit run reports 1989 pass and 0 fail. The non-zero exit came from the grep filter finding no `# pass` lines in that output format, not from a test failure.

**Cause:** In `Tokenizer.emStrong` (`src/Tokenizer.ts`), the character before a delimiter run was checked with `rules.inline.punctuation`. That regex deliberately excludes `*` and `_`. So an opener such as `_` in `*_#a_` or `*__#__` was not treated as preceded by punctuation. It then failed the left-flanking check when followed by punctuation like `#`, `(` or `[`.

**Fix:** When the previous character isn't part of the same run, `prevPunct` now counts `*` and `_` as punctuation. The run-start branch already did this. The change is one line at `src/Tokenizer.ts` line 923.

`npm run build:esbuild` followed by `node .crew/repro.mjs` printed PASS and exited 0. I didn't run lint or type checks.

## Fix
Branch crew/case-031-20261223070816, commit 508ee1eb35579176dc2bf8218a5f73e5925d1783.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 30 new inputs through `new Marked({silent:true}).parse` with `.crew/probe/a.mjs`. Every output matched what I expect from CommonMark.

- **Reported cases:** all five inputs from the report now give the expected HTML.
- **Variants of the bug:** these all render correctly:
  - `*_a_`
  - `*_(a)_`
  - `*_#a_ b`
  - `a*_#a_`
  - `*_#a_ and *_#b_`
  - `**__#__`
  - `*_`x`_`
  - `*_[a](b)_`
  - `~*_#a_`
- **Inputs that used to work:** these still render correctly:
  - `_#a_`
  - `*#a*`
  - `**#a**`
  - `*_#a_*`
  - `_*a*_`
  - `__*#*__`
  - `_**#**_`
  - `*__#__*`
  - `*[a]*`
- **No over-matching:** `*_ #a_` stays as plain text, because `_` followed by a space can't open emphasis.

I did not run the repo's spec or unit test suites, only these probe inputs.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 47 s.
