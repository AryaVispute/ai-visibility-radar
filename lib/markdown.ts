/**
 * A small Markdown parser for AI answers (no dependencies). Covers what models
 * actually write: headings, paragraphs, bold/italic, inline code, links, bare
 * URLs, nested lists, block quotes, fenced code, horizontal rules and tables.
 * Produces a plain tree; components/shared/highlighted-response.tsx renders it
 * as React elements (never raw HTML), so answers can't inject markup.
 */

export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] };

export interface ListItem {
  content: Inline[];
  children: Block[];
}

export type Block =
  | { type: "heading"; level: number; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "quote"; children: Block[] }
  | { type: "code"; value: string }
  | { type: "hr" }
  | { type: "table"; header: Inline[][]; rows: Inline[][][] };

/* ------------------------------------------------------------------ */
/* Inline                                                              */
/* ------------------------------------------------------------------ */

// Groups: 1 code | 2 strong delimiter, 3 strong text | 4 link text, 5 link href |
// 6 bare URL | 7 em delimiter, 8 em text
const INLINE =
  /(`[^`\n]+`)|(\*\*|__)(?=\S)([\s\S]*?\S)\2|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?'"*_])|(?<![\w*])(\*|_)(?=[^\s*_])([^*_\n]*?[^\s*_])\7(?![\w*])/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const index = m.index ?? 0;
    if (index > last) out.push({ type: "text", value: text.slice(last, index) });
    if (m[1]) out.push({ type: "code", value: m[1].slice(1, -1) });
    else if (m[2]) out.push({ type: "strong", children: parseInline(m[3]) });
    else if (m[4]) out.push({ type: "link", href: m[5], children: parseInline(m[4]) });
    else if (m[6]) out.push({ type: "link", href: m[6], children: [{ type: "text", value: m[6] }] });
    else if (m[7]) out.push({ type: "em", children: parseInline(m[8]) });
    last = index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*(```|~~~)/;
const QUOTE = /^\s{0,3}>\s?/;
const LIST_ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const indentOf = (line: string) => line.match(/^\s*/)?.[0].replace(/\t/g, "    ").length ?? 0;
const isBlank = (line: string) => line.trim() === "";

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|")) row = row.slice(0, -1);
  return row.split("|").map((cell) => cell.trim());
}

function startsBlock(lines: string[], i: number): boolean {
  const line = lines[i];
  return (
    HEADING.test(line) ||
    HR.test(line) ||
    FENCE.test(line) ||
    QUOTE.test(line) ||
    LIST_ITEM.test(line) ||
    (line.includes("|") && i + 1 < lines.length && TABLE_DIVIDER.test(lines[i + 1]))
  );
}

/** Parses a list starting at lines[i]; returns the block and the next line index. */
function parseList(lines: string[], i: number): [Block, number] {
  const first = lines[i].match(LIST_ITEM)!;
  const baseIndent = indentOf(lines[i]);
  const ordered = /\d/.test(first[2]);
  const items: ListItem[] = [];

  while (i < lines.length) {
    const m = lines[i].match(LIST_ITEM);
    if (!m || indentOf(lines[i]) !== baseIndent || /\d/.test(m[2]) !== ordered) break;
    const contentLines = [m[3]];
    const childLines: string[] = [];
    i++;
    // Continuation lines, nested lists and indented paragraphs belong to this item.
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) {
        const next = lines.slice(i + 1).find((l) => !isBlank(l));
        if (next !== undefined && indentOf(next) > baseIndent) {
          childLines.push("");
          i++;
          continue;
        }
        break;
      }
      const indent = indentOf(line);
      if (indent <= baseIndent && (LIST_ITEM.test(line) || startsBlock(lines, i))) break;
      if (indent <= baseIndent && childLines.length === 0 && !LIST_ITEM.test(line)) {
        contentLines.push(line.trim()); // lazy continuation of the item's text
        i++;
        continue;
      }
      if (indent <= baseIndent) break;
      childLines.push(line.slice(Math.min(indent, baseIndent + 2)));
      i++;
    }
    items.push({ content: parseInline(contentLines.join(" ")), children: childLines.length ? parseBlocks(childLines) : [] });
    // Loose lists: a blank line between items of the same list.
    if (i < lines.length && isBlank(lines[i])) {
      const nextIndex = lines.findIndex((l, j) => j > i && !isBlank(l));
      if (nextIndex > 0 && LIST_ITEM.test(lines[nextIndex]) && indentOf(lines[nextIndex]) === baseIndent) i = nextIndex;
    }
  }
  return [{ type: "list", ordered, start: ordered ? Number.parseInt(first[2], 10) || 1 : 1, items }, i];
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const fence = line.trim().slice(0, 3);
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) body.push(lines[i++]);
      i++; // closing fence
      blocks.push({ type: "code", value: body.join("\n") });
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, children: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_DIVIDER.test(lines[i + 1])) {
      const header = splitRow(line).map(parseInline);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && !isBlank(lines[i])) rows.push(splitRow(lines[i++]).map(parseInline));
      blocks.push({ type: "table", header, rows });
      continue;
    }
    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].replace(QUOTE, ""));
      blocks.push({ type: "quote", children: parseBlocks(body) });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const [list, next] = parseList(lines, i);
      blocks.push(list);
      i = next;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines, i))) para.push(lines[i++].trim());
    blocks.push({ type: "paragraph", children: parseInline(para.join(" ")) });
  }
  return blocks;
}

export function parseMarkdown(text: string): Block[] {
  return parseBlocks(text.replace(/\r\n?/g, "\n").split("\n"));
}
