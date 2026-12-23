# Report: case-031

Run: case-031-20261223165506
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
**Cause:** In `Tokenizer.emStrong` (`src/Tokenizer.ts`), the "previous character is punctuation" test used only the Unicode punctuation regex. That regex doesn't include `*` or `_`. After a failed opener such as `*` in `*_#a_`, the next opener `_` saw `*` as an ordinary character. It then didn't count as left-flanking, so no emphasis formed. The code already treated `*` and `_` as punctuation when the delimiter run began before the current position. It didn't do this when the previous character was the adjacent delimiter.

**Fix:** `prevPunct` now also counts `*` and `_` as punctuation when the previous character is one of them.

**Checks:**
- `.crew/repro.mjs` exits 0 and prints `PASS`.
- Spec tests pass (1989 of 1989).
- Unit tests pass (243 of 243).

I didn't run lint or the type check.

The bug is fixed. The one-line change is in `src/Tokenizer.ts`: `emStrong` now counts `*` and `_` as punctuation when the previous character is one of them.

I re-ran the full chain as a single command: `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs`. It exited 0, so the build, spec tests, unit tests and `.crew/repro.mjs` all passed. I did not run lint or the type check.

## Fix
Branch crew/case-031-20261223165506, commit 51269b849759e2916aee57eb508acdbdb40739cd.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5e3f6944..3a4e52a5 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -920,7 +920,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
     if (runStart < srcStart) {
       prevChar = runPrevChar;
     }
-    const prevPunct = runStart < srcStart ? runPrevPunct : !!this.rules.inline.punctuation.exec(prevChar);
+    const prevPunct = runStart < srcStart
+      ? runPrevPunct
+      : (prevChar === '*' || prevChar === '_' || !!this.rules.inline.punctuation.exec(prevChar));
 
     // _ can't be between two alphanumerics. \p{L}\p{N} includes non-english alphabet/numbers as well
     if (match[4] && prevChar.match(this.rules.other.unicodeAlphaNumeric)) return;

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I built with `npm run build:esbuild` and ran 27 inputs through `new Marked({silent:true}).parse()` in `.crew/probe/p.mjs`.

- **Target cases:** all 5 now give the expected output.
- **Similar inputs:**
  - `*_a_` gives `*<em>a</em>`.
  - `_*a*` gives `_<em>a</em>`.
  - `*_#_` gives `*<em>#</em>`.
  - `*(_a_` gives `*(<em>a</em>`.
  - `*_#a_ b` gives `*<em>#a</em> b`.
- **Inputs that used to work:**
  - `*_a_*` gives nested `<em><em>a</em></em>`.
  - `**_a_**` gives `<strong><em>a</em></strong>`.
  - `***a***` gives `<em><strong>a</strong></em>`.
  - `__*#*__` gives `<strong><em>#</em></strong>`.
  - `*_[l](u)_` gives `*<em><a href="u">l</a></em>`.
  - `*_`x`_` gives `*<em><code>x</code></em>`.
- **Negative cases:**
  - `a*_#_b` stays literal.
  - `*_ a_` stays literal.
  - `*a__` stays literal.
  - `_a*_` gives `<em>a*</em>`.
  - `**a*` gives `*<em>a</em>`.

I checked these against CommonMark flanking rules by hand, not against a reference parser.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 53 s.
