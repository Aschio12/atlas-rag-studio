/**
 * A small Markdown parser for chat answers (Phase 8.1).
 *
 * It produces a tree of plain data, and the renderer turns that into React elements, so model
 * output can never become HTML: there is no innerHTML anywhere, and a link is only followed if its
 * address is http, https or mailto. Supported: headings, paragraphs (a line break stays a line
 * break, as models write them), bold, italic, strikethrough, inline code, fenced code blocks,
 * quotes, bullet and numbered lists (nested by indentation), tables, rules, links, and the
 * engine's citation markers `[S1]`, `[S1][S2]` and `[S1, S2]`, which become `cite` nodes.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong" | "em" | "del"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "cite"; labels: string[] }
  | { type: "br" };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "code"; lang: string; code: string; closed: boolean }
  | { type: "quote"; children: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: Block[][] }
  | { type: "table"; header: Inline[][]; align: ("left" | "right" | "center" | null)[]; rows: Inline[][][] }
  | { type: "rule" };

const SAFE_URL = /^(https?:\/\/|mailto:)/i;
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  return SAFE_URL.test(trimmed) ? trimmed : null;
}

export const CITATION = /\[\s*(S\d+(?:\s*[,;]\s*S\d+)*)\s*\]/gi;

/** While an answer streams, a half-written marker at the very end ("[S", "[S12") would flash as
 * text; hold it back until it is complete. */
export function trimPartialCitation(text: string): string {
  return text.replace(/\[\s*(?:S\d*(?:\s*[,;]\s*(?:S\d*)?)*)?\s*$/i, "");
}

// Alternatives, tried in this order at each position. A marker is skipped when escaped with a
// backslash, and underscores only emphasise at word edges ("snake_case_name" stays as written).
const INLINE = new RegExp(
  [
    "(?<code>`+)(?<codeText>[\\s\\S]*?[^`])\\k<code>(?!`)", // `code`
    "(?<cite>\\[\\s*S\\d+(?:\\s*[,;]\\s*S\\d+)*\\s*\\](?:\\s*\\[\\s*S\\d+(?:\\s*[,;]\\s*S\\d+)*\\s*\\])*)", // [S1][S2]
    "\\[(?<linkText>[^\\]\\n]+)\\]\\((?<href>[^)\\s]+)(?:\\s+\"[^\"]*\")?\\)", // [text](url)
    "(?<strong>(?<!\\\\)\\*\\*|(?<![\\w\\\\])__)(?<strongText>(?!\\s)[\\s\\S]*?[^\\s\\\\])\\k<strong>(?!\\w)", // **bold**
    "(?<del>(?<!\\\\)~~)(?<delText>(?!\\s)[\\s\\S]*?[^\\s\\\\])~~", // ~~strike~~
    "(?<em>(?<![\\w*_\\\\])[*_])(?<emText>(?![\\s*_])[\\s\\S]*?[^\\s*_\\\\])\\k<em>(?!\\w)", // *italic*
    "(?<auto>https?:\\/\\/[^\\s<>)\\]]+[^\\s<>)\\].,;:!?'\"])", // bare address
  ].join("|"),
  "gi",
);

function citeLabels(raw: string): string[] {
  return [...raw.matchAll(/S\d+/gi)].map((m) => m[0].toUpperCase());
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (node: Inline) => {
    const last = out.at(-1);
    if (node.type === "text" && last?.type === "text") last.text += node.text;
    else out.push(node);
  };
  const plain = (chunk: string) => {
    chunk.split("\n").forEach((line, i) => {
      if (i > 0) push({ type: "br" });
      if (line) push({ type: "text", text: line.replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, "$1") });
    });
  };
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const g = m.groups!;
    const index = m.index!;
    if (index > last) plain(text.slice(last, index));
    last = index + m[0].length;
    if (g.code !== undefined) push({ type: "code", text: g.codeText!.replace(/^ (.*) $/s, "$1") });
    else if (g.cite !== undefined) push({ type: "cite", labels: citeLabels(g.cite) });
    else if (g.href !== undefined) {
      const href = safeHref(g.href);
      if (href) push({ type: "link", href, children: parseInline(g.linkText!) });
      else plain(m[0]); // an unsafe address stays visible text, not a link
    } else if (g.strong !== undefined) push({ type: "strong", children: parseInline(g.strongText!) });
    else if (g.del !== undefined) push({ type: "del", children: parseInline(g.delText!) });
    else if (g.em !== undefined) push({ type: "em", children: parseInline(g.emText!) });
    else if (g.auto !== undefined) push({ type: "link", href: g.auto, children: [{ type: "text", text: g.auto }] });
  }
  if (last < text.length) plain(text.slice(last));
  return out;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^\n]*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const BULLET = /^(\s*)([-*+])\s+(.*)$/;
const NUMBERED = /^(\s*)(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function alignment(cell: string): "left" | "right" | "center" | null {
  const c = cell.trim();
  if (c.startsWith(":") && c.endsWith(":")) return "center";
  if (c.endsWith(":")) return "right";
  if (c.startsWith(":")) return "left";
  return null;
}

const isBlank = (line: string) => line.trim() === "";
const indentOf = (line: string) => line.length - line.trimStart().length;

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlank(line)) {
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1]!;
      const code: string[] = [];
      i += 1;
      let closed = false;
      while (i < lines.length) {
        if (new RegExp(`^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`).test(lines[i]!)) {
          closed = true;
          i += 1;
          break;
        }
        code.push(lines[i]!);
        i += 1;
      }
      blocks.push({ type: "code", lang: fence[2] ?? "", code: code.join("\n"), closed });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1]!.length as 1, children: parseInline(heading[2]!) });
      i += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      i += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i]!)) {
        inner.push(QUOTE.exec(lines[i]!)![1]!);
        i += 1;
      }
      blocks.push({ type: "quote", children: parseBlocks(inner.join("\n")) });
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1]!) && lines[i + 1]!.includes("-")) {
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]!).map(alignment);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && !isBlank(lines[i]!) && lines[i]!.includes("|")) {
        const cells = splitRow(lines[i]!);
        rows.push(header.map((_, c) => parseInline(cells[c] ?? "")));
        i += 1;
      }
      blocks.push({ type: "table", header: header.map((h) => parseInline(h)), align, rows });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (bullet || numbered) {
      const ordered = !bullet;
      const match = (bullet ?? numbered)!;
      const base = match[1]!.length;
      const items: Block[][] = [];
      const start = ordered ? Number(numbered![2]) : 1;
      while (i < lines.length) {
        const current = lines[i]!;
        const m = (ordered ? NUMBERED : BULLET).exec(current);
        if (!m || m[1]!.length !== base) break;
        const body = [m[3]!];
        i += 1;
        // lines indented further belong to this item (continuations and nested lists)
        while (i < lines.length && !isBlank(lines[i]!) && indentOf(lines[i]!) > base) {
          body.push(lines[i]!.slice(Math.min(indentOf(lines[i]!), base + 2)));
          i += 1;
        }
        items.push(parseBlocks(body.join("\n")));
        if (i < lines.length && isBlank(lines[i]!) && i + 1 < lines.length && (ordered ? NUMBERED : BULLET).test(lines[i + 1]!)) i += 1;
      }
      blocks.push({ type: "list", ordered, start, items });
      continue;
    }

    // a paragraph runs until a blank line or the start of another kind of block
    const para: string[] = [];
    while (
      i < lines.length &&
      !isBlank(lines[i]!) &&
      !(para.length > 0 && (FENCE.test(lines[i]!) || HEADING.test(lines[i]!) || QUOTE.test(lines[i]!) || BULLET.test(lines[i]!) || NUMBERED.test(lines[i]!)))
    ) {
      para.push(lines[i]!.replace(/\s+$/, ""));
      i += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join("\n")) });
  }
  return blocks;
}

/** The labels cited anywhere in a text, in order of first appearance: ["S1", "S3"]. */
export function citedLabels(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(CITATION)) {
    for (const label of citeLabels(m[1]!)) if (!found.includes(label)) found.push(label);
  }
  return found;
}

/** "S3" becomes 3, the number a reader sees in the chip. */
export function labelNumber(label: string): number {
  return Number(label.replace(/\D/g, ""));
}
