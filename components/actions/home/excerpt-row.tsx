"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";
import { InfiniteMovingCards } from "@/components/ui/infinite-moving-cards";
import type { AnswerExcerpt } from "@/lib/actions/excerpts";

/** A slow drift of real lines from the latest run, the recommended brand underlined (never colored). */
export function ExcerptRow({ excerpts }: { excerpts: AnswerExcerpt[] }) {
  const [paused, setPaused] = useState(false);
  const items = excerpts.map((e) => ({
    name: e.model,
    title: `recommends ${e.brand}`,
    quote: (
      <>
        “{e.text.slice(0, e.start)}
        <span className="underline decoration-1 underline-offset-4">
          {e.text.slice(e.start, e.end)}
        </span>
        {e.text.slice(e.end)}”
      </>
    ),
  }));
  return (
    <div className="space-y-3">
      <InfiniteMovingCards
        items={items}
        speed="slow"
        paused={paused}
        label="Lines from AI answers in the latest radar run"
      />
      <div className="flex justify-end px-5 md:px-10 motion-reduce:hidden">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-hover hover:text-foreground"
        >
          {paused ? (
            <Play aria-hidden className="size-3.5" />
          ) : (
            <Pause aria-hidden className="size-3.5" />
          )}
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </div>
  );
}
