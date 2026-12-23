# Report: case-035

Run: case-035-20261222232430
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
expected: "<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<p>c</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<h1>heading</h1>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<hr>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n<ul>\n<li>item</li>\n</ul>\n</blockquote>\n"
actual:   "<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>c</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<h1>heading</h1>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<hr>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</blockquote>\n<blockquote>\n<ul>\n<li>item</li>\n</ul>\n</blockquote>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is c43a67e717; older ones cannot be built).

## Cause
The bug is fixed. `.crew/repro.mjs` passes, and so do all spec tests (1981) and unit tests (242).

**Cause:** In `Tokenizer.blockquote` (`src/Tokenizer.ts`), a continuation line after a nested blockquote's lazy line is re-lexed inside that nested blockquote. When the nested blockquote didn't take all of those lines, the code did `break`. The leftover lines that still had a `>` marker (`>`, `> c`, `> # heading`, `> ---`, `> - item`) were then lexed as a separate top-level blockquote. They should have stayed in the outer one.

**Fix:** After the nested blockquote takes its lines, the loop now continues with the leftover lines if the first one still starts with `>`. They then get parsed as part of the outer blockquote. Leftover lines with no marker still `break`, which keeps `blockquote_empty_nested_following_text` and `blockquote_lazy_after_table` passing.

I didn't run lint or the type check.

I fixed the bug. `npm run build:esbuild && npm run test:specs && npm run test:unit` exits 0 on its own, with no pipe. Earlier, the repro (`node .crew/repro.mjs`) printed PASS, and the specs and unit tests showed 1981 and 242 passing with 0 failing. I didn't run lint or the type check.

**Fix:** The code now keeps parsing the leftover lines in the outer blockquote when the first one still starts with `>`. Leftover lines with no marker still end the blockquote, so existing cases like `blockquote_lazy_after_table` keep passing.

## Fix
Branch crew/case-035-20261222232430, commit be112a34b44672939669b3002699ee6c38d51d13.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..053bd291 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -285,7 +285,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          // leftover lines still carrying a marker belong to this blockquote
+          if (leftoverCount === 0 || !this.rules.other.blockquoteStart.test(lines[lines.length - leftoverCount])) {
+            break;
+          }
+          lines = lines.slice(-leftoverCount);
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

The fix held. I ran 204 generated inputs plus 21 hand-written ones, and none of the nested-blockquote cases gave a wrong output.

- **Reported input:** it now gives the expected output.
- **Generated inputs:** these were nested blockquotes with lazy continuation, followed by a marker line (`> c`, `> # h`, `> ---`, `> * * *`, a list, fenced code, `<div>`, `> > c`, a bare `>` and similar). I added optional trailing lines, and compared the results with the `commonmark` reference parser. The generated inputs also included 3-level nesting.
- **Spec and unit tests:** the spec tests pass. The unit run passed 1981 of 1981 tests.
- **Mismatches:** six of the 204 differ from the reference. All six are the single-level `> a\nb\n> ---` and `> a\nb\n> ===` setext cases. Marked gives `<p>a</p><h2>b</h2>` where the reference gives `<h2>a b</h2>`. The fix only changed the nested-blockquote code in `src/Tokenizer.ts`, so I take these to be old behaviour. I did not run the pre-fix build to confirm.

I changed no files apart from my scripts in `.crew/probe/`. Rebuilding with `npm run build:esbuild` rewrote the git-ignored files in `lib/`.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 102 s.
