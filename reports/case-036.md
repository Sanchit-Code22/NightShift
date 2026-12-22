# Report: case-036

Run: case-036-20261222185900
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
expected: "<p>[foo</p>\n\n<p>bar]: /url</p>\n\n<p>[foo</p>\n\n<p>bar]</p>\n\n<p><a href=\"/url\">baz\nqux</a></p>\n"
actual:   "<p>[foo</p>\n<p>bar]</p>\n<p><a href=\"/url\">baz\nqux</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1711dbb573; older ones cannot be built).

## Cause
The bug was in the block-level link definition rule in `src/rules.ts`. The repro now passes, and the spec suite passes (1973 tests, 0 failures). I didn't see the unit-test result: my `grep` pattern matched nothing in its output, so I haven't confirmed that `npm run test:unit` passes.

**Cause:** the label pattern for `[label]: /url` (`_blockLabel`) accepted newlines, including blank lines. So `[foo\n\nbar]: /url` was parsed as a definition and dropped from the output. A link label can't contain a blank line.

**Fix:** the label pattern now allows a newline only when it isn't followed by a blank line. `[baz\nqux]: /url` still works as a definition.

I ran the build with `npm run build:esbuild` and `node .crew/repro.mjs`, which printed "PASS: output is as expected".

I've now confirmed the fix. `npm run build:esbuild && npm run test:specs && npm run test:unit` ran on its own and exited 0, so the spec and unit suites both pass. `node .crew/repro.mjs` also passed earlier, printing "PASS: output is as expected".

## Fix
Branch crew/case-036-20261222185900, commit c34d18afb662bdcd5f1ccec55aa5b101b0e939b2.
Changed files: src/rules.ts
```diff
diff --git a/src/rules.ts b/src/rules.ts
index 5086d19a..07e7dc32 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -148,7 +148,7 @@ const lheadingGfm = edit(lheadingCore)
   .getRegex();
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
-const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
+const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
 const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
   // An escaped delimiter is part of the title, so a backslash must consume the

```

## Second opinion
Verdict: HOLDS

I couldn't break the fix. I'm finishing up with the verdict now.

- **Reported input:** it now gives the expected output. `[foo` and `bar]: /url` come out as separate paragraphs, `[foo` and `bar]` stay literal, and the `[baz\nqux]` definition and link still work.
- **Labels with a blank line:** these stay literal when the blank line is empty, whitespace-only (`"[a\n  \nb]"`) or CRLF. They also stay literal inside a blockquote and a list item, and when the label has several blank lines or a following definition.
- **Labels without a blank line:** multi-line labels still resolve as definitions (`[foo\nbar]: /url`, three lines, a trailing newline before `]`). Single-line definitions, destinations on the next line and titles spanning one line break are unchanged.
- **Unfixed title bug (not caused by the fix):** a definition title containing a blank line (`[foo]: /url "ti\n\ntle"`) is still accepted as a link with a title. CommonMark says this should not be a definition. The fix only changed the label pattern, so I'm treating it as out of scope.

VERDICT: HOLDS

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 62 s.
