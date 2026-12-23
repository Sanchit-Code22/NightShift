# Report: case-031

Run: case-031-20261223134843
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
The repro now passes (exit 0), and all 1989 spec tests pass. I didn't see the unit-test totals. The `test:unit` output was filtered to a pass/fail line that never printed, so the unit tests are unconfirmed.

**Cause:** in `Tokenizer.emStrong`, the character before an opener is checked with `rules.inline.punctuation`. That regex excludes `*` and `_`. So in `*_#a_` or `*__#__`, a `_` run that followed `*` wasn't treated as preceded by punctuation. It therefore couldn't open emphasis before punctuation like `#`, `(` or `[`. The run-start branch of the same code already counted `*` and `_` as punctuation.

**Fix:** in `src/Tokenizer.ts`, the `prevPunct` check now also treats a previous `*` or `_` as punctuation, matching the other branch.

The build, spec tests and unit tests now pass in one unpiped run (`npm run build:esbuild && npm run test:specs && npm run test:unit`, exit 0). The repro passed earlier in this session.

The fix is the one-line change in `src/Tokenizer.ts` described above. The `prevPunct` check now treats a previous `*` or `_` as punctuation.

## Fix
Branch crew/case-031-20261223134843, commit fcfd40671a32432ba22484288eb4b2b15df723e6.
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

I couldn't break the fix. I built with `npm run build:esbuild` and ran 28 inputs through `new Marked({silent:true}).parse`, using the script `.crew/probe/a.mjs`.

- **Reported inputs:** all five now match the expected output.
- **New inputs:** these gave correct output:
  - the same shapes with other content: `*_#_`, `**_#a_`, `*__a__`, `*_[a](b)_`, ``*_`x`_``, `*_#a_ b`, and `a *_#a_ b *c*`
  - closers that don't pair with the opener, such as `*#a_` and `*_ #a_`, which stay plain text
  - nesting that used to work, such as `*_#a_*`, `_*#a*_`, `**_#a_**`, `*foo _#bar_ baz*`, `*_a_*` and `***a**`
- **Edge cases checked by hand against CommonMark's flanking rules:** `_*_#a_` gives `<em>*</em>#a_`, and `*_#a*` gives `<em>_#a</em>`. I didn't run a reference parser.

I changed no files except the probe script. The build rewrote the git-ignored `lib/` bundles.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 68 s.
