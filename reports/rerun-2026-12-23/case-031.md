# Report: case-031

Run: case-031-20261222220200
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
**Cause:** In `emStrong` (`src/Tokenizer.ts`), the character before an opener only counted as punctuation if it matched the punctuation regex. That regex doesn't include `*` or `_`. In `*_#a_`, the first `*` fell through as plain text. The `_` that followed then saw `*` before it, which the code didn't treat as punctuation. It required the opener to be left-flanking, and `_#` has punctuation after it, so it wasn't. That blocked the `<em>`.

**Fix:** When the opener isn't part of an earlier delimiter run, `prevPunct` now also treats a preceding `*` or `_` as punctuation. That's the same rule the code already used for `runPrevPunct` when the run starts earlier.

`node .crew/repro.mjs` now passes. After rebuilding with `npm run build:esbuild`, the spec tests (1989) and unit tests (243) also pass. I didn't run lint or the type check.

I re-ran the build, spec tests and unit tests as one command with no pipe, and it exited 0. The fix works as described above. I haven't run lint or the type check.

## Fix
Branch crew/case-031-20261222220200, commit 26e534a04d1c637d99d65a3386571dc76aaf7ea9.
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

I couldn't break the fix. All five inputs from the report now give the expected output.

I ran 28 new inputs after building with `npm run build:esbuild`, using `.crew/probe/a.mjs`. They covered:
- `*_` and `_*` openers with `#`, `(`, `[`, backticks and links.
- Nesting and closing variants: `*_a_*`, `_*a_*`, `***a***`, `**__#__`, and `* _#a_` (a list item).
- Spaced and preceded forms: `*_ a_`, `a*_#a_`, and `*_#a_ b`.

The outputs matched what I'd expect from CommonMark for every one I checked. Examples:
- `_*a_*` gives `<em>*a</em>*`.
- `**__#__` gives `**<strong>#</strong>`.
- `*_ a_` stays plain text.
- `*_a_*` gives `<em><em>a</em></em>`.

`npm run test:specs` exited 0, and `npm run test:unit` passed 1989 of 1989 tests. The `test:specs` output was cut off by `tail`, so I only have its exit code for that run.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 52 s.
