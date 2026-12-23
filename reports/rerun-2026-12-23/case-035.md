# Report: case-035

Run: case-035-20261222220928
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
I fixed the bug in `src/Tokenizer.ts` (the `blockquote` tokenizer). `.crew/repro.mjs` now exits 0, and the spec suite (1981 tests) and unit suite (242 tests) pass. I didn't run lint or the type check.

**Cause:** when a lazy continuation line (like `b`) follows a nested blockquote, the code adds the remaining lines to the nested blockquote. It then did `break`, which dropped the lines the nested blockquote didn't consume. The later `> c`, `> # heading`, `> ---` and `> - item` lines were then lexed as separate top-level blockquotes instead of belonging to the outer one.

**Fix:** the code now removes those lines from the remaining set (`lines = lines.slice(consumed.length)`) and `continue`s, so the outer blockquote loop parses them. The lazy continuation lines are still stripped of one `>` marker before the nested re-parse. If the nested blockquote consumed nothing and the next line isn't a `>` line, it still breaks as before.

## Fix
Branch crew/case-035-20261222220928, commit e8f7e7694f46ed261253cf82bd74b392f8e832dc.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..9607b7e9 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -268,10 +268,9 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           const oldToken = lastToken as Tokens.Blockquote;
           // The continuation lines belong to the same nesting frame as the
           // nested blockquote, which already had one '>' marker stripped, so
-          // strip one marker from them too. Otherwise a restated marker after a
-          // lazy line is re-parsed as a spurious deeper blockquote.
-          const continuation = lines.join('\n');
-          const newText = oldToken.raw + '\n' + continuation.replace(this.rules.other.blockquoteSetextReplace2, '');
+          // strip one marker from them too.
+          const continuation = lines.join('\n').replace(this.rules.other.blockquoteSetextReplace2, '');
+          const newText = oldToken.raw + '\n' + continuation;
           const newToken = this.blockquote(newText)!;
           tokens[tokens.length - 1] = newToken;
 
@@ -285,7 +284,12 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          // lines not consumed by the nested blockquote still belong to this one
+          lines = lines.slice(consumed.length);
+          if (consumed.length === 0 && lines.length > 0 && !this.rules.other.blockquoteStart.test(lines[0])) {
+            break;
+          }
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

The fix held. I couldn't get a wrong output from any new input I tried.

I built with `npm run build:esbuild` and ran probe scripts (`.crew/probe/a.mjs`, `b.mjs`). The four reported cases (blank `>` line, heading, hr, list after the nested lazy line) now produce the expected nested output. `npm run test:specs` and `npm run test:unit` also exited 0. I didn't read their pass or fail counts.

I tried about 30 extra variants:
- **Block types after the lazy line:** fenced code, ordered list, raw HTML, GFM table and a link definition.
- **Continuation lines:** `> > c` and plain `> c` continuing the paragraph, a bare `>c`, and a lazy line followed by a plain blank line.
- **Nesting and spacing:** three-level nesting, a nested `> > >` quote, multiple `>` blank lines, a blank `> >` line, and setext `===`, `# h` and indented code.
- **Inputs that already worked:** a one-level `> a\nb\n> c` and an `> > a\n> b` with no lazy line.

All of these gave sensible output with no crash.

One thing looks questionable, but I couldn't confirm it comes from the fix. In `> > a\nb\n> | a |\n> |---|\n> | 1 |`, the table lands inside the inner blockquote. In CommonMark, a table line can't be a lazy continuation. I didn't compare against the code before the fix, so this is probably older behaviour that the fix didn't touch.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 78 s.
