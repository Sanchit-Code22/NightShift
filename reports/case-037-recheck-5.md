# Report: case-037

Run: case-037-20261223105851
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
expected: "<pre><code>code\n```~~~\nstill code\n</code></pre>\n\n<pre><code>code\n~~~```\nstill code\n</code></pre>\n\n<pre><code>code\n</code></pre>\n\n<p>after</p>\n"
actual:   "<pre><code>code\n</code></pre>\n<p>still code</p>\n<pre><code>\n~~~\ncode\n~~~```\nstill code\n~~~\n</code></pre>\n<p>code</p>\n<pre><code>\nafter\n</code></pre>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 23b9d0137f; older ones cannot be built).

## Cause
The bug was in the closing-fence pattern in `src/rules.ts`. The repro now prints "PASS: output is as expected" and exits 0. Before this fix it exited 1. The spec suite passes with 1971 tests. I didn't see a result for `npm run test:unit`, so I haven't confirmed the unit tests. I also didn't run lint or type checks.

**Cause:** the closing fence allowed any mix of `` ` `` and `~` after the opening fence, as in `\1[~`]*`. A line like `` ```~~~ `` therefore closed a fence opened with `` ``` ``. CommonMark only lets a closing fence repeat the same character as the opening one.

**Fix:** after the opening fence, the closing fence may now only be followed by more of its own character. I did this with a lookbehind, `(?:(?<=`)`*|(?<=~)~*)`, so the capture groups keep their numbering.

The bug is fixed. A clean run of `npm run build:esbuild && npm run test:specs && npm run test:unit` exited 0, so the spec suite and the unit tests both pass. The repro also passes: `node .crew/repro.mjs` prints "PASS: output is as expected" and exits 0. I didn't run lint or the type checks.

The cause and the fix are the ones from my earlier answer. The closing-fence pattern in `src/rules.ts` accepted a mix of `` ` `` and `~`, so `` ```~~~ `` closed a fence opened with `` ``` ``. A closing fence may now only repeat the opening fence's own character.

## Fix
Branch crew/case-037-20261223105851, commit 1d81240729f1e058ee618981748e197624d60f78.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index aa23c9b4..dfbc45a4 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -118,7 +118,7 @@ export const other = {
 
 const newline = /^(?:[ \t]*(?:\n|$))+/;
 const blockCode = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
-const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/;
+const fences = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1(?:(?<=`)`*|(?<=~)~*) *(?=\n|$)|$)/;
 const hr = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
 const heading = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
 const bullet = / {0,3}(?:[*+-]|\d{1,9}[.)])/;

```

## Second opinion
Verdict: HOLDS

The fix held against everything I tried. I found no input where the new output is wrong because of the fix.

I built with `npm run build:esbuild` and ran 19 inputs through `new Marked({silent:true}).parse` in `.crew/probe/a.mjs`.

- **Reported input:** it now gives exactly the expected output, three `<pre><code>` blocks and `<p>after</p>`.
- **Closing fence with trailing text:** ```` ``` x ````, `~~~x` and ```` ```~~~ ```` stay inside the block as code.
- **Longer closing fences:** `~~~~` and ```` ````` ```` close a shorter opening fence, and a shorter closing fence does not close a longer one (4 backticks opened, 3 inside).
- **Closing fence indent:** up to 3 spaces of indent closes the block; 4 spaces leaves it as code.
- **Trailing spaces and other fences:** trailing spaces after a closing fence still close it, and `~~~` inside a backtick fence is code.
- **Nesting and endings:** the same behavior holds inside a blockquote and a list item, and an unterminated block at end of input renders as code.

One oddity: a trailing tab after a closing fence (```` ```\t ```` or `~~~ \t`) does not close the block. CommonMark 0.31 would close it. I didn't run the original build, so I can't say whether this is new. The fence regex at `src/rules.ts:121` only allows trailing spaces (` *`), so it looks unrelated to this fix.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 57 s.
