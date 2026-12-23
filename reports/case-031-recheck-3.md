# Report: case-031

Run: case-031-20261223082206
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
Fixed. `.crew/repro.mjs` now passes, and the spec suite (1989 tests, 0 failures) and unit tests exit 0.

**Cause:** In `emStrong` (`src/Tokenizer.ts`), the character before an opener is checked for punctuation with `rules.inline.punctuation`. That regex deliberately excludes `*` and `_`. After a failed `*` opener, the next opener (`_#a_`, `__#__`) saw `*` as its previous character. It then counted as non-punctuation next to punctuation (`#`, `(`, `[`), so the opener was not left-flanking and the emphasis was rejected.

**Fix:** When computing `prevPunct`, a previous `*` or `_` that differs from the current delimiter character now counts as punctuation. This matches how the code already treats `runPrevPunct`. The same-character case is left as before, so runs like `**` still work as they did.

I did not run lint or the type checks.

## Fix
Branch crew/case-031-20261223082206, commit 6796d7f26810f69a04abca0970ff6bd93d5f7194.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5e3f6944..2badff7b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -920,7 +920,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (runStart < srcStart) {
       prevChar = runPrevChar;
     }
-    const prevPunct = runStart < srcStart ? runPrevPunct : !!this.rules.inline.punctuation.exec(prevChar);
+    const prevPunct = runStart < srcStart ? runPrevPunct
+      : (prevChar !== delimChar && (prevChar === '*' || prevChar === '_')) || !!this.rules.inline.punctuation.exec(prevChar);
 
     // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
     if (match[4] && prevChar.match(this.rules.other.unicodeAlphaNumeric)) return;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 26 inputs through `new Marked({silent:true}).parse` (script: `.crew/probe/a.mjs`).

- **Reported cases:** all five now give the expected output.
- **New inputs:** these were `*_a_`, `**_#a_`, `*__a__`, `_*_a_`, `__*#a_`, `_*#a*`, `*_#a_*`, `*_a_b`, `*_` followed by a code span, `a*_#a_` and `*a _#b_`. Each result matches what I get by applying the CommonMark delimiter-flanking rules by hand.
- **Inputs that used to work:** `**_a_**` still gives strong plus em. `_*a*_` and `*_a_*` still give nested em, and `__*#__` and `*__#a__*` still give the expected output. The intraword `*_a_b` stays plain text, as it should.

I made no changes apart from the probe script. I did not run the spec or unit test suites.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 49 s.
