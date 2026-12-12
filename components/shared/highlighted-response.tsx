import { Fragment } from "react";
import { BRANDS, OWN_BRAND } from "@/lib/types";
import { cn } from "@/lib/utils";

const pattern = new RegExp(`(${BRANDS.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");

/** Renders an AI answer with brand names underlined (AeroLeads bold). No color. */
export function HighlightedResponse({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("space-y-2 text-[15px] leading-relaxed", className)}>
      {text.split("\n").map((line, i) =>
        line.trim() === "" ? null : (
          <p key={i} className={/^\d+\./.test(line) ? "pl-5 -indent-5" : undefined}>
            {line.split(pattern).map((part, j) =>
              (BRANDS as readonly string[]).includes(part) ? (
                <span key={j} className={part === OWN_BRAND ? "mention-own" : "mention"}>
                  {part}
                </span>
              ) : (
                <Fragment key={j}>{part}</Fragment>
              ),
            )}
          </p>
        ),
      )}
    </div>
  );
}
