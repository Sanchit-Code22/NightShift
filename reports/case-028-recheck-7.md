# Report: case-028

Run: case-028-20261223151910
Outcome: **solved** (fixed on attempt 1)
Confidence: **65 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 0 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<blockquote>\n<p>foo\n</span></p>\n</blockquote>\n<blockquote>\n<p>foo\n<a href=\"bar\">\nbaz</p>\n</blockquote>\n<blockquote>\n<blockquote>\n<p>foo\n</em></p>\n</blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
actual:   "<blockquote>\n<p>foo</p>\n</span></blockquote>\n<blockquote>\n<p>foo</p>\n<a href=\"bar\">\nbaz</blockquote>\n<blockquote>\n<blockquote>\n<p>foo</p>\n</em></blockquote>\n</blockquote>\n<blockquote>\n<p>foo</p>\n</blockquote>\n<div>\n</div>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is fa70b90c7b; older ones cannot be built).

## Cause
Fixed. `.crew/repro.mjs` now passes. The spec suite (1997 tests) and the unit suite (243 tests) pass. I didn't run lint or the type check.

**Cause:** A lazy continuation line in a blockquote, such as `</span>` or `<a href="bar">`, was split off from its paragraph. Those lines look like a block start (HTML block type 7) that can't interrupt a paragraph. `Tokenizer.blockquote` split the lines at the first line without `>` and lexed the rest as a separate chunk. There the HTML tokenizer picked them up as HTML blocks, so they ended up outside the `<p>`.

**Fix:** The change is in `src/Tokenizer.ts`, in `blockquote()`. When the last token is a paragraph and the next lines have no `>` marker, those lazy lines are now appended to the paragraph's `raw` and `text`. The pending inline-parse entry is updated to match, and the lines are added to the blockquote's `raw` and `text`. Lines starting with `>` are still handled by the existing loop.

The fix is confirmed. I ran `npm run build:esbuild && npm run test:specs && npm run test:unit && node .crew/repro.mjs` as one command, and it exited 0. That covers the build, the spec suite, the unit suite and `.crew/repro.mjs`. I didn't run lint or the type check.

## Fix
Branch crew/case-028-20261223151910, commit a2289fc0350ed481fe1b06d28dfea92ac5fa6c89.
Changed files: src/Tokenizer.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 5ddd4eb4..06e2b47f 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -313,6 +313,21 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
           }
           lines = lines.slice(consumedCount);
           continue;
+        } else if (lastToken?.type === 'paragraph' && !this.rules.other.blockquoteStart.test(lines[0])) {
+          // lazy continuation lines belong to the paragraph, even when they
+          // look like a block start that cannot interrupt a paragraph (e.g. `</span>`)
+          let n = 0;
+          while (n < lines.length && !this.rules.other.blockquoteStart.test(lines[n])) n++;
+          const lazy = lines.slice(0, n).join('\n');
+          const para = lastToken as Tokens.Paragraph;
+          para.raw += '\n' + lazy;
+          para.text += '\n' + lazy;
+          const queued = this.lexer.inlineQueue.at(-1);
+          if (queued) queued.src = para.text;
+          raw = `${raw}\n${lazy}`;
+          text = `${text}\n${lazy}`;
+          lines = lines.slice(n);
+          continue;
         }
       }
 

```

## Second opinion
Verdict: BROKEN

The fix handles the reported input correctly. I found one input class it gets wrong, but plain lazy text already fails the same way, so it isn't a regression.

**What I ran:** I built with `npm run build:esbuild` and probed about 25 inputs. The probes cover headings, lists, fences, hr, html blocks, tables, link definitions, setext `===`, a nested quote and a quoted fence after the lazy line. I ran them with `{silent:true}`, with `pedantic` added, and with `gfm:false` added. The `gfm:false` run was only partly reviewed because the tool output was truncated. The `pedantic` run was never viewed.

**Held:**
- The original input gives the expected output.
- A lazy `</span>` followed by `# h`, a list, a fence, `---` or `-` still ends the paragraph correctly.
- `> > bar` and `> # h` after the lazy line parse correctly.

**Wrong:** a blank quote line (`>`) after the lazy line should end the paragraph. The fix merges the next quoted paragraph into it instead.
- `"> foo\n</span>\n>\n> bar\n"` gives `<p>foo\n</span>\nbar</p>`. The expected output is `<p>foo\n</span></p><p>bar</p>`.
- `"> foo\n</span>\n> \n> bar\n"` gives the same wrong merge.
- `"> foo\nlazy\n>\n> bar\n"` gives `<p>foo\nlazy\nbar</p>`, which is wrong in the same way. That input doesn't reach the new branch, so this bug predates the fix.
- `"> foo\n>\n> bar\n"` gives two paragraphs, which is correct.

The probe scripts are `.crew/probe/a.mjs` and `.crew/probe/b.mjs`.

VERDICT: BROKEN — `"> foo\n</span>\n>\n> bar\n"` and `"> foo\n</span>\n> \n> bar\n"` merge two paragraphs that should be separate.

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 82 s.
