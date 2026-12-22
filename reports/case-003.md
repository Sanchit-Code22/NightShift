# Report: case-003

Run: case-003-20261221195956
Outcome: **solved** (fixed on attempt 1)
Confidence: **70 / 100**

| Part | Points | Max |
|---|---|---|
| repro test failed before the fix | 20 | 20 |
| repro and existing tests pass on the fix | 30 | 30 |
| time of death found and verified | 0 | 20 |
| fix found with few attempts | 15 | 15 |
| second opinion could not break the fix | 5 | 15 |

## Evidence
Repro test before the fix:

```
FAIL: output differs
expected: "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a></p>\n\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now))\">https://example.com/app?_g=(time:(from:now-15m,to:now))</a>)</p>\n\n<p><a href=\"http://example.com/a(b\">http://example.com/a(b</a></p>\n\n<p><a href=\"http://www.example.com/a(b\">www.example.com/a(b</a> c</p>\n\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n\n<p><a href=\"http://example.com/a)b(c\">http://example.com/a)b(c</a>)</p>\n"
actual:   "<p><a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>)</p>\n<p>(see <a href=\"https://example.com/app?_g=(time:(from:now-15m,to:now)\">https://example.com/app?_g=(time:(from:now-15m,to:now)</a>))</p>\n<p><a href=\"http://example.com/a\">http://example.com/a</a>(b</p>\n<p><a href=\"http://www.example.com/a\">www.example.com/a</a>(b c</p>\n<p><a href=\"http://example.com/a(b)\">http://example.com/a(b)</a>)</p>\n<p><a href=\"http://example.com/a)b(c)\">http://example.com/a)b(c)</a></p>\n"
```

## Time of death
Inconclusive: no commit passes the repro test (the oldest buildable commit tried that fails is 7b1842b368; older ones cannot be built).

## Cause
I fixed the bug: the repro now passes, and your example input gives the expected HTML.

**Cause:** the GFM autolink cleanup regex (`_backpedal` in `src/rules.ts`) only accepted parentheses as flat `(...)` pairs. Nested parentheses like `(time:(…))` lost the final `)`, and a lone `(` cut the link off. A trailing `)` could also stay in the link when it shouldn't, as in `a)b(c)`.

**Fix:**
- `_backpedal` now handles only trailing punctuation and entities, and treats parentheses as ordinary characters.
- `Tokenizer.url` follows the GFM rule: it drops a trailing `)` only when the link has more `)` than `(`.
- The counting is done once per link, by a new `countExcessClosingParens` helper in `src/helpers.ts`.

**Checks:** spec tests (2229), unit tests (408), UMD, CJS, type and lint checks all pass; lint reports one warning in `src/Tokens.ts`, which I didn't edit. The ReDoS check on the changed regex reported no problems.

**Performance:** a contrived URL ending in tens of thousands of repeated `.)` is slow both before and after, and my change makes it about 2x slower (40,000 repeats: about 1.5s before, 3.3s now). Long runs of plain `)` are now faster. I didn't run the general benchmark.

I didn't add a spec test because you asked me not to change test files.

I re-ran the whole check chain on the final code and it exited 0: build, spec tests, unit tests, lint, type checks, UMD, CJS and the repro. The earlier type-check failure happened because I had run only the quick build, which doesn't generate the type declarations. The full build fixes it, with no code change needed.

## Fix
Branch crew/case-003-20261221195956, commit 40cc9277d610d3905fb82b6787ddf00a06d9ef81.
Changed files: src/Tokenizer.ts, src/helpers.ts, src/rules.ts
```diff
diff --git a/src/Tokenizer.ts b/src/Tokenizer.ts
index 4816db3e..b4c5e52b 100644
--- a/src/Tokenizer.ts
+++ b/src/Tokenizer.ts
@@ -11,6 +11,7 @@ import {
   trimTrailingSpaceTabNewline,
   cachedLastPossibleEmStrongCloserIndex,
   cachedLastPossibleDelCloserIndex,
+  countExcessClosingParens,
 } from './helpers.ts';
 import type { Rules } from './rules.ts';
 import type { _Lexer } from './Lexer.ts';
@@ -1492,9 +1493,16 @@ export class _Tokenizer<ParserOutput = string, RendererOutput = string> {
       } else {
         // do extended autolink path validation
         let prevCapZero;
+        // GFM: a trailing `)` is left out of the link only if it has no matching `(`.
+        // Counted once because _backpedal never removes a parenthesis.
+        let excessParens = countExcessClosingParens(cap[0]);
         do {
           prevCapZero = cap[0];
           cap[0] = this.rules.inline._backpedal.exec(cap[0])?.[0] ?? '';
+          while (excessParens > 0 && cap[0].endsWith(')')) {
+            cap[0] = cap[0].slice(0, -1);
+            excessParens--;
+          }
         } while (prevCapZero !== cap[0]);
         text = cap[0];
         if (cap[1] === 'www.') {
diff --git a/src/helpers.ts b/src/helpers.ts
index 49bb6cfa..8b436894 100644
--- a/src/helpers.ts
+++ b/src/helpers.ts
@@ -218,6 +218,26 @@ export function findClosingBracket(str: string, b: string) {
   return -1;
 }
 
+/**
+ * How many more `)` than `(` the string has (negative if more `(`).
+ */
+export function countExcessClosingParens(str: string) {
+  if (str.indexOf(')') === -1) {
+    return 0;
+  }
+
+  let excess = 0;
+  for (let i = 0; i < str.length; i++) {
+    if (str[i] === '(') {
+      excess--;
+    } else if (str[i] === ')') {
+      excess++;
+    }
+  }
+
+  return excess;
+}
+
 interface LastPossibleEmStrongCloserIndex {
   /** Last `*` run that can close emphasis or strong. `-1` if none. */
   '*': number;
diff --git a/src/rules.ts b/src/rules.ts
index 857c8bea..18a6ad05 100644
--- a/src/rules.ts
+++ b/src/rules.ts
@@ -684,7 +684,8 @@ const inlineGfm: Record<InlineKeys, RegExp> = {
     .replace('protocol', _caseInsensitiveProtocol)
     .replace('email', edit(_extendedEmail).replace('@', '(@)').getRegex())
     .getRegex(),
-  _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,
+  // parentheses are balanced separately by trimUnmatchedClosingParens
+  _backpedal: /(?:[^?!.,:;*_'"~&]+|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~]+(?!$))+/,
   // Retained for Lexer.rules backwards compatibility; Tokenizer.del uses delLDelim/delRDelim.
   del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,
   text: gfmText(true),

```

## Second opinion
Verdict: UNKNOWN

nput_tokens":27036,"gate_input_tokens":26285,"raw_context_window_tokens":1000000,"effective_input_window_tokens":938000,"context_limit_source":"provider live","context_limit_confidence":"exact","requested_output_tokens":0,"estimated_context_utilization_millionths":27036,"actual_context_utilization_millionths":30721,"estimated_usd_micros":42921,"usd_origin":"local_estimate","pricing":[{"origin":"models_dev_reference","estimate_only":true,"accounting_unavailable":false}],"service_tier":"standard","service_tier_source":"served","provider_tool_items_raw":2,"provider_tool_calls_effective":2},{"process_scope_id":"fecae874d8b190e6c0aece25ea47d4df","sequence":6,"logical_request_sequence":6,"attempt":1,"lane":"memory_extraction","requested_provider":"claude_code","provider_profile":"claude-plan","requested_model":"claude-haiku-5-5","wire_protocol":"open_ai_chat_completions","requested_service_tier":"standard","dispatch_evidence":"transport_dispatch","settlement":"settled","usage_authority":"unavailable","usage_unavailable_reason":"attempt_not_accepted","estimated_input_tokens":3530,"raw_context_window_tokens":1000000,"effective_input_window_tokens":938000,"context_limit_source":"user override","context_limit_confidence":"exact","requested_output_tokens":2048,"estimated_context_utilization_millionths":5578,"cost_unavailable_reason":"pricing_unavailable","service_tier":"standard","service_tier_source":"requested"}],"unpriced_provider_cost_exposure_usd_micros":1730,"unpriced_provider_cost_exposure_attempts":1}},"provider":"claude_code","configured_model":"claude-sonnet-5-5","model_steps":4,"sandbox_degraded":false,"approval_bypass":false,"error":"non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permission-mode auto-approve-ask allows each request once without saving rules, and a matching PermissionRequest hook can answer the request"}

## Limits
Tirion runs: 3. Active time: 181 s.
