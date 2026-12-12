import { Fragment, type ReactNode } from "react";
import { parseMarkdown, type Block, type Inline } from "@/lib/markdown";
import { BRANDS, OWN_BRAND } from "@/lib/types";
import { cn } from "@/lib/utils";

const BRAND_PATTERN = new RegExp(`(${BRANDS.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");

/** Underlines tracked brands in plain text (AeroLeads also bold). Never color. */
function highlight(text: string): ReactNode {
  return text.split(BRAND_PATTERN).map((part, i) =>
    (BRANDS as readonly string[]).includes(part) ? (
      <span key={i} className={part === OWN_BRAND ? "mention-own" : "mention"}>
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

interface RenderOptions {
  /** Underline tracked brand names. */
  brands: boolean;
  /** Added to Markdown heading levels: 3 under an answer card (h4+), 1 on a page section. */
  headingOffset: number;
}

function renderInline(nodes: Inline[], o: RenderOptions): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "text":
        return <Fragment key={i}>{o.brands ? highlight(node.value) : node.value}</Fragment>;
      case "strong":
        return (
          <strong key={i} className="font-semibold">
            {renderInline(node.children, o)}
          </strong>
        );
      case "em":
        return <em key={i}>{renderInline(node.children, o)}</em>;
      case "code":
        return (
          <code key={i} className="num rounded-sm bg-hover px-1 py-0.5 text-[0.85em]">
            {node.value}
          </code>
        );
      case "link":
        return (
          <a key={i} href={node.href} target="_blank" rel="noreferrer nofollow" className="underline decoration-muted-foreground underline-offset-4 hover:decoration-foreground">
            {renderInline(node.children, o)}
          </a>
        );
    }
  });
}

/** Answer headings sit under the card's model heading (h3), so they start at h4. */
const HEADING_STYLES: Record<number, string> = {
  1: "text-base font-semibold",
  2: "text-base font-semibold",
  3: "text-[15px] font-semibold",
  4: "text-[15px] font-medium",
  5: "text-sm font-medium",
  6: "text-sm font-medium text-muted-foreground",
};

function renderBlocks(blocks: Block[], o: RenderOptions): ReactNode {
  return blocks.map((block, i) => {
    switch (block.type) {
      case "heading": {
        const Tag = `h${Math.min(6, block.level + o.headingOffset)}` as "h2" | "h3" | "h4" | "h5" | "h6";
        return (
          <Tag key={i} className={cn("pt-2 leading-snug", HEADING_STYLES[block.level])}>
            {renderInline(block.children, o)}
          </Tag>
        );
      }
      case "paragraph":
        return <p key={i}>{renderInline(block.children, o)}</p>;
      case "list": {
        const items = block.items.map((item, j) => (
          <li key={j} className="pl-1">
            {renderInline(item.content, o)}
            {item.children.length ? <div className="mt-1 space-y-1">{renderBlocks(item.children, o)}</div> : null}
          </li>
        ));
        return block.ordered ? (
          <ol key={i} start={block.start} className="list-decimal space-y-1 pl-5 marker:text-muted-foreground">
            {items}
          </ol>
        ) : (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">
            {items}
          </ul>
        );
      }
      case "quote":
        return (
          <blockquote key={i} className="space-y-2 border-l pl-4 text-muted-foreground">
            {renderBlocks(block.children, o)}
          </blockquote>
        );
      case "code":
        return (
          <pre key={i} className="num overflow-x-auto rounded-md border px-3 py-2 text-[13px] leading-relaxed">
            <code>{block.value}</code>
          </pre>
        );
      case "hr":
        return <hr key={i} className="border-border" />;
      case "table":
        return (
          <div key={i} className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm">
              <thead className="border-b">
                <tr>
                  {block.header.map((cell, j) => (
                    <th key={j} scope="col" className="px-3 py-2 font-semibold">
                      {renderInline(cell, o)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {block.header.map((_, c) => (
                      <td key={c} className="px-3 py-2 align-top">
                        {renderInline(row[c] ?? [], o)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  });
}

/** Renders an AI answer's Markdown with brand names underlined (AeroLeads bold). No color. */
export function HighlightedResponse({ text, className }: { text: string; className?: string }) {
  return <div className={cn("space-y-3 text-[15px] leading-relaxed", className)}>{renderBlocks(parseMarkdown(text), { brands: true, headingOffset: 3 })}</div>;
}

/** Plain Markdown (findings, build log): no brand underlining; "# x" renders one level below the page heading. */
export function Markdown({ text, className, headingOffset = 1 }: { text: string; className?: string; headingOffset?: number }) {
  return <div className={cn("space-y-3 leading-relaxed", className)}>{renderBlocks(parseMarkdown(text), { brands: false, headingOffset })}</div>;
}
