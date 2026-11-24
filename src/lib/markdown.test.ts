import { describe, expect, it } from "vitest";
import { citedLabels, labelNumber, parseBlocks, parseInline, safeHref, trimPartialCitation, type Block, type Inline } from "./markdown";

const text = (s: string): Inline => ({ type: "text", text: s });

describe("parseInline", () => {
  it("reads emphasis, strikethrough and code", () => {
    expect(parseInline("a **bold** and *it* and ~~gone~~ and `x < y`")).toEqual([
      text("a "), { type: "strong", children: [text("bold")] }, text(" and "), { type: "em", children: [text("it")] },
      text(" and "), { type: "del", children: [text("gone")] }, text(" and "), { type: "code", text: "x < y" },
    ]);
  });

  it("nests emphasis inside bold and keeps underscores inside words", () => {
    expect(parseInline("**a *b* c**")).toEqual([{ type: "strong", children: [text("a "), { type: "em", children: [text("b")] }, text(" c")] }]);
    expect(parseInline("snake_case_name stays")).toEqual([text("snake_case_name stays")]);
    expect(parseInline("2 * 3 * 4")).toEqual([text("2 * 3 * 4")]);
  });

  it("turns citation markers into cite nodes, adjacent or combined", () => {
    expect(parseInline("Refunds take 14 days [S1].")).toEqual([text("Refunds take 14 days "), { type: "cite", labels: ["S1"] }, text(".")]);
    expect(parseInline("both [S1][S2] and [S1, S3]")).toEqual([
      text("both "), { type: "cite", labels: ["S1", "S2"] }, text(" and "), { type: "cite", labels: ["S1", "S3"] },
    ]);
    expect(parseInline("[s2]")).toEqual([{ type: "cite", labels: ["S2"] }]); // case does not matter
    expect(parseInline("[note]")).toEqual([text("[note]")]);
  });

  it("makes links only for safe addresses", () => {
    expect(parseInline("[docs](https://example.com/a?b=1)")).toEqual([{ type: "link", href: "https://example.com/a?b=1", children: [text("docs")] }]);
    expect(parseInline("[mail](mailto:a@b.co)")[0]).toMatchObject({ type: "link", href: "mailto:a@b.co" });
    expect(parseInline("[x](javascript:alert(1))")).toEqual([text("[x](javascript:alert(1))")]);
    expect(parseInline("[x](data:text/html;base64,AAA)")).toEqual([text("[x](data:text/html;base64,AAA)")]);
    expect(parseInline("see https://example.com/x.")).toEqual([text("see "), { type: "link", href: "https://example.com/x", children: [text("https://example.com/x")] }, text(".")]);
  });

  it("keeps line breaks and honours backslash escapes", () => {
    expect(parseInline("one\ntwo")).toEqual([text("one"), { type: "br" }, text("two")]);
    expect(parseInline("\\*not italic\\*")).toEqual([text("*not italic*")]);
  });

  it("never produces markup from angle brackets", () => {
    expect(parseInline("<script>alert(1)</script> <img src=x onerror=y>")).toEqual([text("<script>alert(1)</script> <img src=x onerror=y>")]);
  });

  it("leaves an unclosed marker as text", () => {
    expect(parseInline("a **never closed")).toEqual([text("a **never closed")]);
    expect(parseInline("a `never closed")).toEqual([text("a `never closed")]);
  });
});

describe("parseBlocks", () => {
  it("separates paragraphs by blank lines and keeps single line breaks", () => {
    const blocks = parseBlocks("first line\nsecond line\n\nnext paragraph");
    expect(blocks).toHaveLength(2);
    expect((blocks[0] as Extract<Block, { type: "paragraph" }>).children).toEqual([text("first line"), { type: "br" }, text("second line")]);
  });

  it("reads headings of every level and a rule", () => {
    expect(parseBlocks("# One\n## Two ##\n###### Six\n\n---")).toMatchObject([
      { type: "heading", level: 1 }, { type: "heading", level: 2, children: [text("Two")] }, { type: "heading", level: 6 }, { type: "rule" },
    ]);
  });

  it("reads fenced code with its language and does not interpret what is inside", () => {
    const [block] = parseBlocks("```python\nprint('**x**')\n# not a heading\n```");
    expect(block).toEqual({ type: "code", lang: "python", code: "print('**x**')\n# not a heading", closed: true });
    expect(parseBlocks("~~~\nraw\n~~~")[0]).toMatchObject({ type: "code", lang: "", code: "raw" });
  });

  it("shows an unclosed fence (a stream in progress) as an open code block", () => {
    expect(parseBlocks("text\n\n```js\nconst a = 1;")).toMatchObject([{ type: "paragraph" }, { type: "code", lang: "js", code: "const a = 1;", closed: false }]);
  });

  it("a longer fence can contain a shorter one", () => {
    const [block] = parseBlocks("````md\n```\ninner\n```\n````");
    expect(block).toMatchObject({ type: "code", code: "```\ninner\n```", closed: true });
  });

  it("reads bullet and numbered lists, with the number the list starts at", () => {
    const [bullets, numbers] = parseBlocks("- a\n- b\n\n3. c\n4. d");
    expect(bullets).toMatchObject({ type: "list", ordered: false });
    expect((bullets as Extract<Block, { type: "list" }>).items).toHaveLength(2);
    expect(numbers).toMatchObject({ type: "list", ordered: true, start: 3 });
  });

  it("nests lists by indentation", () => {
    const [list] = parseBlocks("- parent\n  - child one\n  - child two\n- sibling") as Extract<Block, { type: "list" }>[];
    expect(list!.items).toHaveLength(2);
    const nested = list!.items[0]![1] as Extract<Block, { type: "list" }>;
    expect(nested.type).toBe("list");
    expect(nested.items).toHaveLength(2);
  });

  it("does not take a rule for a bullet, or a bullet for a rule", () => {
    expect(parseBlocks("- - -")[0]).toMatchObject({ type: "rule" });
    expect(parseBlocks("- item")[0]).toMatchObject({ type: "list" });
  });

  it("reads quotes, which can hold other blocks", () => {
    const [quote] = parseBlocks("> quoted **text**\n> - and a list") as Extract<Block, { type: "quote" }>[];
    expect(quote!.type).toBe("quote");
    expect(quote!.children.map((c) => c.type)).toEqual(["paragraph", "list"]);
  });

  it("reads tables with alignment, padding short rows", () => {
    const [table] = parseBlocks("| Plan | Price |\n|:--|--:|\n| Free | 0 |\n| Pro |") as Extract<Block, { type: "table" }>[];
    expect(table!.type).toBe("table");
    expect(table!.align).toEqual(["left", "right"]);
    expect(table!.header).toEqual([[text("Plan")], [text("Price")]]);
    expect(table!.rows[0]).toEqual([[text("Free")], [text("0")]]);
    expect(table!.rows[1]).toHaveLength(2);
  });

  it("does not mistake a line with a pipe for a table", () => {
    expect(parseBlocks("a | b\nnot a separator")[0]!.type).toBe("paragraph");
  });

  it("copes with empty input and Windows line endings", () => {
    expect(parseBlocks("")).toEqual([]);
    expect(parseBlocks("a\r\n\r\nb")).toHaveLength(2);
  });

  it("puts citation markers inside every kind of block", () => {
    const blocks = parseBlocks("- first [S1]\n- second [S2]\n\n| a |\n|---|\n| x [S3] |");
    expect(JSON.stringify(blocks)).toContain('"labels":["S1"]');
    expect(JSON.stringify(blocks)).toContain('"labels":["S3"]');
  });
});

describe("citations", () => {
  it("lists what was cited, once each, in order", () => {
    expect(citedLabels("a [S2] b [S1][S2] c [S3, S1]")).toEqual(["S2", "S1", "S3"]);
    expect(citedLabels("nothing")).toEqual([]);
  });

  it("turns a label into the number a reader sees", () => {
    expect(labelNumber("S12")).toBe(12);
  });

  it("holds back a marker that is still being written", () => {
    expect(trimPartialCitation("It takes 14 days [S")).toBe("It takes 14 days ");
    expect(trimPartialCitation("It takes 14 days [S12")).toBe("It takes 14 days ");
    expect(trimPartialCitation("both [S1][")).toBe("both [S1]");
    expect(trimPartialCitation("done [S1]")).toBe("done [S1]");
    expect(trimPartialCitation("array[0")).toBe("array[0"); // not a citation: it has letters before it
  });

  it("only follows safe addresses", () => {
    expect(safeHref("https://a.b")).toBe("https://a.b");
    expect(safeHref(" HTTP://a.b ")).toBe("HTTP://a.b");
    expect(safeHref("javascript:1")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("/relative")).toBeNull();
  });
});
