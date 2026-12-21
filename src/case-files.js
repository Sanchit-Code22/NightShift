// Steps 4 and 5: what goes in cases/<id>/case.json (symptom only) and
// answers/<id>.json (the secret answer).

// The case describes the symptom: input, expected output, actual output.
export const COMPARISON_NOTES = {
  exact: 'The output must match the expected output character for character, including whitespace.',
  'html-equivalent':
    'The output is compared as HTML, not as text. Differences in whitespace between tags, attribute order and self-closing slashes (<br> vs <br/>) are ignored. Tags, text and attribute values must still match.',
};

export function comparisonFor(options) {
  return options?.renderExact ? 'exact' : 'html-equivalent';
}

export function buildCaseJson({ id, version, symptom }) {
  const comparison = comparisonFor(symptom.options);
  return {
    id,
    project: 'marked',
    version,
    summary: 'Converting this Markdown to HTML does not give the expected output.',
    call: 'new Marked(options).parse(input)',
    options: symptom.options,
    comparison,
    comparisonNote: COMPARISON_NOTES[comparison],
    input: symptom.input,
    expectedOutput: symptom.expected,
    actualOutput: symptom.actual,
  };
}

// The answer: the fix commit, the files it changed and the hidden tests.
export function buildAnswerJson({ id, fix, parent, subject, changedFiles, hiddenTests }) {
  return { id, fixCommit: fix, parentCommit: parent, subject, changedFiles, hiddenTests };
}

// Return a list of leaks: the fix hash (full or abbreviated) or its message
// found in text that agents will see.
export function findLeaks(text, { fix, subject }) {
  const leaks = [];
  for (const len of [40, 12, 8, 7]) {
    if (text.includes(fix.slice(0, len))) leaks.push(`fix hash (${len} chars)`);
  }
  // trimEnd() is linear, so the regexes below need no leading/trailing \s*
  // (those made them backtrack slowly on long runs of spaces).
  const trimmed = subject.trimEnd();
  const pr = /\(#\d+\)$/.exec(trimmed)?.[0];
  const bare = pr ? trimmed.slice(0, trimmed.length - pr.length).trimEnd() : trimmed;
  if (bare && text.includes(bare)) leaks.push('commit subject');
  if (pr && text.includes(pr)) leaks.push('pull request number');
  return [...new Set(leaks)];
}
