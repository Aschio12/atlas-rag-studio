import { Fragment } from "react";
import { parseBlocks, trimPartialCitation, type Block, type Inline } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./code-block";

type Renderers = { citation?: (label: string) => React.ReactNode };

function renderInline(nodes: Inline[], r: Renderers): React.ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "text":
        return <Fragment key={i}>{node.text}</Fragment>;
      case "br":
        return <br key={i} />;
      case "code":
        return (
          <code key={i} className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[0.85em]">
            {node.text}
          </code>
        );
      case "strong":
        return <strong key={i}>{renderInline(node.children, r)}</strong>;
      case "em":
        return <em key={i}>{renderInline(node.children, r)}</em>;
      case "del":
        return <del key={i}>{renderInline(node.children, r)}</del>;
      case "link":
        return (
          <a key={i} href={node.href} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2 hover:no-underline">
            {renderInline(node.children, r)}
          </a>
        );
      case "cite":
        return (
          <span key={i} className="mx-0.5 inline-flex gap-0.5 align-baseline">
            {node.labels.map((label) =>
              r.citation ? <Fragment key={label}>{r.citation(label)}</Fragment> : <span key={label}>[{label}]</span>,
            )}
          </span>
        );
    }
  });
}

const HEADING_CLASS = ["", "text-xl", "text-lg", "text-base", "text-sm", "text-sm", "text-sm"];

function renderBlock(block: Block, key: number, r: Renderers): React.ReactNode {
  switch (block.type) {
    case "heading": {
      const Tag = `h${Math.min(block.level + 2, 6)}` as "h3";
      return (
        <Tag key={key} className={cn("mt-4 mb-1.5 font-semibold tracking-tight first:mt-0", HEADING_CLASS[block.level])}>
          {renderInline(block.children, r)}
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="my-2 leading-relaxed first:mt-0 last:mb-0">
          {renderInline(block.children, r)}
        </p>
      );
    case "code":
      return <CodeBlock key={key} lang={block.lang} code={block.code} />;
    case "quote":
      return (
        <blockquote key={key} className="my-3 border-l-2 border-border-strong pl-3 text-muted">
          {block.children.map((b, i) => renderBlock(b, i, r))}
        </blockquote>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag key={key} start={block.ordered ? block.start : undefined} className={cn("my-2 ml-5 flex flex-col gap-1", block.ordered ? "list-decimal" : "list-disc")}>
          {block.items.map((item, i) => (
            <li key={i} className="pl-1 leading-relaxed [&>p]:my-0">
              {item.map((b, j) => renderBlock(b, j, r))}
            </li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div key={key} className="my-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-max text-left text-sm">
            <thead className="bg-surface-2 text-xs text-muted">
              <tr>
                {block.header.map((cell, i) => (
                  <th key={i} scope="col" className="px-3 py-2 font-medium" style={{ textAlign: block.align[i] ?? undefined }}>
                    {renderInline(cell, r)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2" style={{ textAlign: block.align[ci] ?? undefined }}>
                      {renderInline(cell, r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "rule":
      return <hr key={key} className="my-4 border-border" />;
  }
}

/**
 * An answer, rendered. `citation` turns a source label (S1) into whatever should stand for it; and
 * `streaming` holds back a half-written citation marker at the end so it does not flash as text.
 */
export function Markdown({ text, citation, streaming, className }: { text: string; citation?: (label: string) => React.ReactNode; streaming?: boolean; className?: string }) {
  const blocks = parseBlocks(streaming ? trimPartialCitation(text) : text);
  return <div className={cn("text-[15px] break-words", className)}>{blocks.map((b, i) => renderBlock(b, i, { citation }))}</div>;
}
