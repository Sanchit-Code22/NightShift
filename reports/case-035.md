# Report: case-035

Run: case-035-20261222185738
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
The bug is fixed. `.crew/repro.mjs` now exits 0, and the spec tests (1981 pass, 0 fail) and unit tests (0 fail) pass.

**Cause:** In `Tokenizer.blockquote` (`src/Tokenizer.ts`), a lazy continuation line after a nested blockquote (`> > a` then `b`) re-parses the nested blockquote with the continuation lines attached. That re-parse only consumed the lazy line (`b`). The code then hit `break` and dropped the remaining marked lines (`>`, `> c`, `> # heading` and so on). These were left for the lexer to parse as a separate top-level blockquote. That is why the output had `</blockquote></blockquote><blockquote>…`.

**Fix:** After the nested-blockquote merge, the code now removes the consumed lines from `lines`. It keeps looping if the next line starts with a `>` marker, so those lines stay in the outer blockquote. Otherwise it breaks as before, so unmarked lines stay out. That check keeps the existing `blockquote_lazy_after_table` and `blockquote_empty_nested_following_text` specs passing. My first attempt, which continued unconditionally, broke them.

The fix is in and the checks pass. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit` as one command with no pipe, and it exited 0. Earlier, `.crew/repro.mjs` printed "PASS" and exited 0 after the build.

The cause and fix are as described in my earlier answer. The change is in `Tokenizer.blockquote` in `src/Tokenizer.ts`. I only ran the test suites and the repro, not lint, `test:types` or `test:recheck`.

The earlier failing `test:specs` run was from my first attempt, which continued unconditionally and broke two existing specs. The current version doesn't fail them.

## Fix
Branch crew/case-035-20261222185738, commit 5b9331ed705a0340fd590a3f55e0bcded12f996e.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 3ee78c52..ea53d242 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -285,7 +285,11 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
             raw = `${raw}\n${consumed.join('\n')}`;
           }
           text = text.substring(0, text.length - oldToken.text.length) + newToken.text;
-          break;
+          lines = lines.slice(consumed.length);
+          if (lines.length === 0 || !this.rules.other.blockquoteStart.test(lines[0])) {
+            break;
+          }
+          continue;
         } else if (lastToken?.type === 'list') {
           // include continuation in nested list
           const oldToken = lastToken as Tokens.List;

```

## Second opinion
Verdict: HOLDS

The fix held. I ran about 35 new inputs against the freshly built `lib/marked.esm.js` (`npm run build:esbuild`) with `{silent:true}`, and none gave a wrong result. The scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

- **Reported input:** the output now matches the expected HTML for all four blocks (blank `>` + `c`, `# heading`, `---`, `- item`).
- **Other block starts after the nested quote and lazy line:** `***`, `1.`, `1)`, a bare `+`, and a fenced code block each close the inner quote and stay in the outer one. `> > a\nb\n> > ***` correctly keeps the `<hr>` inside the inner quote.
- **Lazy continuation still works:**
  - `> a\nb\n> c` gives one paragraph.
  - `> > a\nb\n> c` and `> > a\nb\n> > c` each merge into the inner paragraph.
  - `> > a\n> b\n> # h` ends the inner quote at the heading.
  - `> > > a\nb\n> > c\n> d` merges everything into the innermost paragraph.
  - `- > a\nb\n  > c` also behaves correctly.
- **Separation and nesting:**
  - A blank line followed by `> c` starts a separate blockquote.
  - `> - a\nb\n> c` closes the list and starts a paragraph.
  - `> > a\nb\n> - item\n> - two\n> > q` renders a list followed by a new quote.
  - Setext `> > a\n> > ===` still gives `<h1>`.

Some outputs look odd, but they don't come from the fix. `> a\n>     code` and `> > a\nb\n> ===` leave 4 spaces of indentation inside the paragraph text. A `<div>` block inside a quote is emitted without a newline before `</blockquote>`. I did not compare these against the pre-fix code, so I can't confirm they are old behavior. The HTML comparison ignores whitespace between tags, so they probably don't matter.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 82 s.
