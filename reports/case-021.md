# Report: case-021

Run: case-021-20261222182517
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
expected: "<p>[a](&lt;b<c>)</p>\n<p>[a](<b>c&gt;)</p>\n<p>[a](<b>&gt;)</p>\n<p>![i](&lt;x<y>)</p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p>[r]: &lt;x<y></p>\n<p>[r]</p>\n"
actual:   "<p><a href=\"b%3Cc\">a</a></p>\n<p><a href=\"b%3Ec\">a</a></p>\n<p><a href=\"b%3E\">a</a></p>\n<p><img src=\"x%3Cy\" alt=\"i\"></p>\n<p><a href=\"b%3Cc\" title=\"t\">a</a></p>\n<p><a href=\"x%3Cy\">r</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 1a5b124c0c; older ones cannot be built).

## Cause
The bug is fixed: `.crew/repro.mjs` now passes after a full build.

**Cause:** `<...>` link destinations were allowed to contain an unescaped `<` or `>`, against CommonMark.
- **Inline links and images** (`src/rules.ts`, `link`): when the `<...>` form failed to match, the bare-URL alternative picked up the same text. The tokenizer then stripped the outer brackets.
- **Reference definitions** (`src/rules.ts`, `def`): `<.*?>` accepted any characters between the brackets.

**Fix:**
- Both rules now use `<(?:\\.|[^\n<>\\])*>`, so only escaped `<` and `>` are allowed inside.
- A bare inline destination can no longer start with `<`.
- `<>` still works as an empty destination.
- I removed the angle-bracket checks in `Tokenizer.link` that the stricter rule makes redundant.

Pedantic mode uses its own link and definition rules, so those are unchanged.

**Checks:**
- Spec tests (2023) and unit tests (251) pass, as do the type, UMD and CJS checks.
- `npm run test:lint` fails on one spacing error in `.crew/repro.mjs`, which I left alone as a provided test file. ESLint on `src` is clean.

I didn't add a spec test, since you asked me not to change test files.

I fixed the bug, but the combined check still fails at `npm run test:lint`, because of a file outside my change.

**The fix:** `<...>` link destinations accepted an unescaped `<` or `>`, both in inline links and images and in reference definitions. I tightened both rules in `src/rules.ts` and removed the checks in `src/Tokenizer.ts` that became redundant.

**Check results:**

| Check | Result |
|---|---|
| Full build and `.crew/repro.mjs` | pass |
| Spec tests (2023) | pass |
| Unit tests (251) | pass |
| Type, UMD and CJS checks | pass |
| `npm run test:lint` | **fails** |

The lint failure is a single error, "Unexpected space before function parentheses", at line 27 of `.crew/repro.mjs`. That is the provided repro test, which I didn't edit, and you asked me not to change test files. Running ESLint on `src` alone passes.



## Fix
Branch crew/case-021-20261222182517, commit 02425974fb31a0059871b5272fc1df4ce2f688b0.
Changed files: src/Tokenizer.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 7f8c03f7..cdd7a326 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -879,18 +879,8 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       }
 
       const trimmedUrl = cap[2].trim();
-      if (!this.options.pedantic && this.rules.other.startAngleBracket.test(trimmedUrl)) {
-        // commonmark requires matching angle brackets
-        if (!(this.rules.other.endAngleBracket.test(trimmedUrl))) {
-          return;
-        }
-
-        // ending angle bracket cannot be escaped
-        const rtrimSlash = rtrim(trimmedUrl.slice(0, -1), '\\');
-        if ((trimmedUrl.length - rtrimSlash.length) % 2 === 0) {
-          return;
-        }
-      } else {
+      // the link rule already validates <...> destinations outside pedantic mode
+      if (this.options.pedantic || !this.rules.other.startAngleBracket.test(trimmedUrl)) {
         // find closing parenthesis
         const lastParenIndex = findClosingBracket(cap[2], '()');
         if (lastParenIndex === -2) {
diff --git a/src/rules.ts b/src/rules.ts
index 46e95143..dadfba42 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -163,7 +163,7 @@ const lheadingGfm = edit(lheadingCore)
 const _paragraph = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
 const blockText = /^[^\n]+/;
 const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
-const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
+const def = edit(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/)
   .replace('label', _blockLabel)
   // An escaped delimiter is part of the title, so a backslash must consume the
   // next character. An optional closer (`\"?`) lets that character backtrack
@@ -488,7 +488,8 @@ const _inlineLabel = edit(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?
 
 const link = edit(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/)
   .replace('label', _inlineLabel)
-  .replace('href', /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/)
+  // A destination starting with '<' must be a well formed <...>, never a bare one.
+  .replace('href', /<(?:\\.|[^\n<>\\])*>|(?!<)[^ \t\n\x00-\x1f]+|(?=\))/)
   // Same as the definition title: the escaped character is not the closer.
   .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/)
   .getRegex();

```

## Second opinion
Verdict: BROKEN

The fix handles the reported case and normal inputs, but I found one regression, at extreme size only.

**Regression: very long `<...>` reference definition**

Input, with options `{"silent":true}`:
```js
'[r]: <data:,' or '[r]: <' + 'x'.repeat(1e7) + '>\n\n[r]'
```
- **Confirmed input:** `'[r]: <' + 'x'.repeat(1e7) + '>\n\n[r]'`.
- **Before the fix:** it produced a link.
- **After the fix:** it returns `An error occurred: ... Maximum call stack size exceeded`. Without `silent` it would presumably throw.
- **Size:** 8,000,000 characters still work (tested with a `data:,` prefix) and 10,000,000 fail.
- **Cause:** the new `def` pattern `<(?:\\.|[^\n<>\\])*>` repeats one character at a time. The inline link rule already failed this way at 10M before the fix.
- **Possible fix (untested):** `<[^\n<>\\]*(?:\\.[^\n<>\\]*)*>`.

**What held**
- `.crew/repro.mjs` passes.
- Spec tests (2023) and unit tests (251) pass.
- I compared the fix with a build of the parent commit across inline links, images, reference definitions, table cells and linked images:
  - **Pedantic mode:** no differences.
  - **Default mode, sampled output:** the changes I inspected reject destinations that CommonMark also rejects, such as an unescaped `<` or `>` inside `<...>`, or an escaped closing `>`.
  - **No-GFM and breaks modes:** the differing destinations are the same kind of invalid input.

Some of the default-mode output was truncated and I didn't read every line.

I only added scripts under `.crew/probe/` (the comparison script also writes a parent-commit build there). Running the requested build and the tests regenerated the git-ignored files in `lib/`.

VERDICT: BROKEN — `'[r]: <' + 'x'.repeat(1e7) + '>\n\n[r]'` (used to give a link, now a stack overflow error; no other wrong output found)

## Tirion permissions
Nothing needed approval.

## Limits
Tirion runs: 2. Active time: 125 s.
