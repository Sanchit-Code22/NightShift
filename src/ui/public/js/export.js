// The morning report as one standalone HTML file: plain HTML and CSS, no scripts and nothing to load,
// so it can be attached to an email or a message. Pure: it only builds text.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);

// The file leaves this computer: home folders lose the user's name.
const withoutHome = (text) => String(text ?? '').replace(/(?:[A-Za-z]:)?[\\/](?:Users|home)[\\/][^\\/\s"'`]+/g, '~');
const safe = (value) => esc(withoutHome(value));

const CSS = `
body { margin: 0; background: #fff; color: #18181b; font: 15px/1.5 -apple-system, "Segoe UI", system-ui, sans-serif; font-variant-numeric: tabular-nums; }
main { max-width: 960px; margin: 0 auto; padding: 32px 24px; }
header { border-top: 6px solid #ffb547; background: #0b1026; color: #fff; padding: 24px; border-radius: 0 0 8px 8px; }
header p { margin: 4px 0 0; color: #b9bdd4; }
header p.lead { font-size: 18px; color: #fff; margin-top: 12px; }
h1 { margin: 0; font-size: 24px; }
h2 { margin: 32px 0 8px; font-size: 18px; }
h3 { margin: 16px 0 4px; font-size: 15px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #e4e4e7; vertical-align: top; }
th { background: #f7f7f8; color: #52525b; }
td.num, th.num { text-align: right; }
.solved { color: #1f8a4c; font-weight: 600; }
.unsolved, .interrupted { color: #b4232c; font-weight: 600; }
footer { margin-top: 32px; color: #52525b; font-size: 13px; }
code { font-family: ui-monospace, Consolas, Menlo, monospace; }
tr { break-inside: avoid; }`;

const cells = (tag, values, numeric) => values.map((v, i) => `<${tag}${numeric.has(i) ? ' class="num"' : ''}>${safe(v)}</${tag}>`).join('');

// rows: arrays of text; the second column is [word, outcome].
function resultsTable(columns, rows, numeric) {
  const body = rows.map(([id, [word, outcome], ...rest]) => {
    const after = new Set([...numeric].map((i) => i - 2));
    return `<tr><td><code>${safe(id)}</code></td><td class="${safe(outcome)}">${safe(word)}</td>${cells('td', rest, after)}</tr>`;
  });
  return `<table><thead><tr>${cells('th', columns, numeric)}</tr></thead><tbody>${body.join('\n')}</tbody></table>`;
}

const item = ({ text, runs }) => `<li>${safe(text)}: ${[...new Set(runs.map((r) => r.caseId))].map((id) => `<code>${safe(id)}</code>`).join(', ')}</li>`;

// report: { title, shift, sentence, numbers: [[label, value]], columns, numeric: column numbers, rows, wrong, made }
export function reportHtml({ title, shift, sentence, numbers, columns, numeric, rows, wrong, made }) {
  const sections = wrong.map((s) => `<h3>${safe(s.title)}</h3><ul>${s.items.map(item).join('')}</ul>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<header>
<h1>${safe(title)}</h1>
<p>${safe(shift)}</p>
<p class="lead">${safe(sentence)}</p>
</header>
<h2>The night in numbers</h2>
<table><tbody>${numbers.map(([label, value]) => `<tr><th scope="row">${safe(label)}</th><td>${safe(value)}</td></tr>`).join('')}</tbody></table>
<h2>Cases</h2>
${resultsTable(columns, rows, new Set(numeric))}
<h2>What went wrong</h2>
${sections || '<p>Nothing: every case that ran was solved and checked, without a crash.</p>'}
<footer>Made ${safe(made)} from the crew's hash-chained logs. Check them again with <code>npm run verify</code>.</footer>
</main>
</body>
</html>
`;
}
