"use client";

/* Aceternity UI "Infinite Moving Cards" (free, ui.aceternity.com/components/infinite-moving-cards), patched:
   monochrome cards with no gradients, rich quotes, clones hidden from screen readers and added once
   (React Strict Mode runs effects twice), and no drift for people who prefer reduced motion:
   the row then scrolls by hand instead. */
import { cn } from "@/lib/utils";
import React, { useEffect, useRef, useState } from "react";

export interface MovingCard {
  quote: React.ReactNode;
  name: string;
  title?: string;
}

export const InfiniteMovingCards = ({
  items,
  direction = "left",
  speed = "fast",
  pauseOnHover = true,
  className,
  label,
  paused = false,
}: {
  items: MovingCard[];
  direction?: "left" | "right";
  speed?: "fast" | "normal" | "slow";
  pauseOnHover?: boolean;
  className?: string;
  /** Accessible name of the list. */
  label?: string;
  /** Stops the drift (a visible pause control should set this). */
  paused?: boolean;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLUListElement>(null);
  const cloned = useRef(false);
  const [start, setStart] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const scroller = scrollerRef.current;
    if (!container || !scroller || cloned.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cloned.current = true;
    for (const item of Array.from(scroller.children)) {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.setAttribute("aria-hidden", "true");
      copy.setAttribute("data-clone", "");
      scroller.appendChild(copy);
    }
    container.style.setProperty(
      "--animation-direction",
      direction === "left" ? "forwards" : "reverse",
    );
    container.style.setProperty(
      "--animation-duration",
      speed === "fast" ? "20s" : speed === "normal" ? "40s" : "90s",
    );
    // Adding the class right after the clones is the component's documented start-up step.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStart(true);
  }, [direction, speed]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "scroller relative z-20 overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_8%,white_92%,transparent)] motion-reduce:overflow-x-auto motion-reduce:[mask-image:none]",
        className,
      )}
    >
      <ul
        ref={scrollerRef}
        aria-label={label}
        className={cn(
          "flex w-max min-w-full shrink-0 flex-nowrap gap-4 py-2",
          start && "animate-scroll",
          pauseOnHover && "hover:[animation-play-state:paused]",
          paused && "[animation-play-state:paused]",
        )}
      >
        {items.map((item, idx) => (
          <li
            className="relative w-[300px] max-w-full shrink-0 rounded-lg border bg-background px-5 py-4 md:w-[380px]"
            key={idx}
          >
            <blockquote>
              <p className="text-[0.9375rem] leading-relaxed">{item.quote}</p>
              <footer className="mt-3 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                <cite className="not-italic">{item.name}</cite>
                {item.title ? (
                  <span className="font-mono tabular-nums">{item.title}</span>
                ) : null}
              </footer>
            </blockquote>
          </li>
        ))}
      </ul>
    </div>
  );
};
