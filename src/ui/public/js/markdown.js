// A small Markdown parser for the crew's reports. It returns plain data, never HTML:
// the browser puts every piece of text into the page with textContent.

const HEADING = /^(#{1,6}) +(\S.*)$/;
const BULLET = /^\s*[-*] +/;
const TABLE_RULE = /^\|[\s:|-]+\|$/;
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`)/;

export function parseInline(text) {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((part) => {
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return { type: 'bold', text: part.slice(2, -2) };
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return { type: 'code', text: part.slice(1, -1) };
      return { type: 'text', text: part };
    });
}

const cells = (line) => line.trim().slice(1, -1).split('|').map((c) => parseInline(c.trim()));

const isRow = (line) => line?.trim().startsWith('|') && line.trim().endsWith('|');

function codeBlock(lines, start) {
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('```')) end++;
  const block = { type: 'code', lang: lines[start].slice(3).trim(), text: lines.slice(start + 1, end).join('\n') };
  return { block, next: end + 1 };
}

function table(lines, start) {
  let end = start + 2;
  while (isRow(lines[end])) end++;
  const block = { type: 'table', head: cells(lines[start]), rows: lines.slice(start + 2, end).map(cells) };
  return { block, next: end };
}

function list(lines, start) {
  let end = start;
  while (end < lines.length && BULLET.test(lines[end])) end++;
  const items = lines.slice(start, end).map((l) => parseInline(l.replace(BULLET, '')));
  return { block: { type: 'list', items }, next: end };
}

const startsTable = (lines, i) => isRow(lines[i]) && TABLE_RULE.test(lines[i + 1]?.trim() ?? '');

const startsBlock = (lines, i) => lines[i].startsWith('```') || HEADING.test(lines[i]) || BULLET.test(lines[i]) || startsTable(lines, i);

// Each newline inside a part becomes its own "break" part.
const keepLineBreaks = (parts) =>
  parts.flatMap((part) =>
    part.text
      .split('\n')
      .flatMap((text, i) => [...(i > 0 ? [{ type: 'break' }] : []), ...(text ? [{ type: part.type, text }] : [])]),
  );

function paragraph(lines, start) {
  let end = start + 1;
  while (end < lines.length && lines[end].trim() && !startsBlock(lines, end)) end++;
  return { block: { type: 'paragraph', inline: keepLineBreaks(parseInline(lines.slice(start, end).join('\n'))) }, next: end };
}

function blockAt(lines, i) {
  if (lines[i].startsWith('```')) return codeBlock(lines, i);
  const heading = HEADING.exec(lines[i]);
  if (heading) return { block: { type: 'heading', level: heading[1].length, inline: parseInline(heading[2]) }, next: i + 1 };
  if (startsTable(lines, i)) return table(lines, i);
  if (BULLET.test(lines[i])) return list(lines, i);
  return paragraph(lines, i);
}

export function parseMarkdown(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    if (!lines[i].trim() || lines[i].startsWith('<!--')) {
      i++;
      continue;
    }
    const { block, next } = blockAt(lines, i);
    blocks.push(block);
    i = next;
  }
  return blocks;
}

// The fix diff of a report, but only when the report was written for this run.
export function reportDiff(text, runId) {
  if (!text?.split('\n').includes(`Run: ${runId}`)) return undefined;
  const blocks = parseMarkdown(text);
  const fix = blocks.findLastIndex((b) => b.type === 'heading' && b.level === 2 && b.inline[0]?.text === 'Fix');
  if (fix < 0) return undefined;
  return blocks.slice(fix + 1).find((b) => b.type === 'code' && b.lang === 'diff')?.text;
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

// The files of a unified diff, each with its counts and its numbered lines.
export function parseDiff(diff) {
  const files = [];
  let file;
  let before = 0;
  let after = 0;
  let inHunk = false;
  for (const text of diff.replace(/\n$/, '').split('\n')) {
    const header = /^diff --git a\/(.+) b\/(.+)$/.exec(text);
    if (header) {
      file = { path: header[2], added: 0, removed: 0, lines: [] };
      files.push(file);
      inHunk = false;
      continue;
    }
    if (!file) continue;
    const hunk = HUNK.exec(text);
    if (hunk) {
      [before, after] = [Number(hunk[1]), Number(hunk[2])];
      inHunk = true;
      file.lines.push({ kind: 'hunk', text });
    } else if (inHunk && text.startsWith('+')) {
      file.added++;
      file.lines.push({ kind: 'add', new: after++, text });
    } else if (inHunk && text.startsWith('-')) {
      file.removed++;
      file.lines.push({ kind: 'del', old: before++, text });
    } else if (inHunk && text.startsWith(' ')) {
      file.lines.push({ kind: 'same', old: before++, new: after++, text });
    }
  }
  return files;
}

// The kind of each diff line, for colouring.
export function diffLineKind(line) {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) return 'meta';
  if (line.startsWith('@@')) return 'hunk';
  if (line.startsWith('+')) return 'add';
  if (line.startsWith('-')) return 'del';
  return 'same';
}
