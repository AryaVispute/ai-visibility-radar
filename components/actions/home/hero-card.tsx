"use client";

import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

export interface HeroAction {
  name: string;
  href: string;
  value: string;
  /** A few words after the number. */
  unit: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
/** Seconds: the radar check reads, the share settles, then the actions switch on one by one. */
const T = { read: 0.2, readFor: 1.1, share: 1.4, actions: 2.3, step: 0.28 };

/**
 * The page's one orchestrated moment, told with real numbers: the radar reads the latest
 * run's recommendations, AeroLeads' share settles at its value, then the 4 actions light up.
 * Plays once. With reduced motion it renders the end state.
 */
export function HeroCard({
  share,
  n,
  actions,
}: {
  share: number | null;
  n: number;
  actions: HeroAction[];
}) {
  const reduce = useReducedMotion();
  const pctValue = share === null ? null : share * 100;
  const final = pctValue === null ? "–" : `${pctValue.toFixed(1)}%`;
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    if (reduce || pctValue === null) return;
    // Start from the bottom of the dial for the count; the server rendered the final value.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown("0.0%");
    const c = animate(0, pctValue, {
      delay: T.share,
      duration: 0.9,
      ease: EASE,
      onUpdate: (v) => setShown(`${v.toFixed(1)}%`),
      onComplete: () => setShown(null),
    });
    return () => c.stop();
  }, [reduce, pctValue]);

  const off = reduce ? false : undefined;
  const barWidth = share === null ? 0 : Math.max(share * 100, 0.8);

  return (
    <figure className="w-full rounded-xl border bg-background">
      <figcaption className="sr-only">
        The latest radar run read {n} AI recommendations. AeroLeads got {final}{" "}
        of them. Four actions follow:{" "}
        {actions.map((a) => `${a.name}, ${a.value} ${a.unit}`).join("; ")}.
      </figcaption>
      <div aria-hidden>
        {/* 1. Radar check */}
        <div className="flex items-baseline justify-between gap-3 border-b px-5 py-3 text-xs text-muted-foreground">
          <span>Latest radar check</span>
          <span className="font-mono tabular-nums">
            {n} recommendations read
          </span>
        </div>
        <div className="h-px bg-border">
          <motion.div
            className="h-px origin-left bg-foreground"
            initial={off ?? { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: T.read, duration: T.readFor, ease: "linear" }}
          />
        </div>

        {/* 2. AeroLeads' share */}
        <motion.div
          className="px-5 pt-5 pb-4"
          initial={off ?? { opacity: 0.25 }}
          animate={{ opacity: 1 }}
          transition={{ delay: T.share - 0.2, duration: 0.4 }}
        >
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-5xl font-medium tracking-[-0.08em] tabular-nums md:text-6xl">
                {shown ?? final}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                of recommendations name{" "}
                <span className="font-semibold text-foreground underline decoration-1 underline-offset-4">
                  AeroLeads
                </span>
              </p>
            </div>
          </div>
          <div className="mt-4 flex h-2.5 w-full gap-px overflow-hidden rounded-sm">
            <motion.div
              className="h-full bg-foreground"
              initial={off ?? { width: 0 }}
              animate={{ width: `${barWidth}%` }}
              transition={{ delay: T.share, duration: 0.9, ease: EASE }}
            />
            <div className="h-full flex-1 bg-[var(--chart-4)]" />
          </div>
          <div className="mt-1.5 flex justify-between text-[0.6875rem] text-muted-foreground">
            <span>AeroLeads</span>
            <span>Every other tool</span>
          </div>
        </motion.div>

        {/* 3. The 4 actions */}
        <ol className="border-t">
          {actions.map((a, i) => (
            <li key={a.href} className="border-b last:border-b-0">
              <div className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <motion.span
                  className="size-2.5 shrink-0 rounded-[2px] border border-foreground"
                  initial={off ?? { backgroundColor: "rgba(0,0,0,0)" }}
                  animate={{ backgroundColor: "var(--foreground)" }}
                  transition={{ delay: T.actions + i * T.step, duration: 0.25 }}
                />
                <motion.span
                  className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
                  initial={off ?? { opacity: 0.3 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: T.actions + i * T.step, duration: 0.3 }}
                >
                  <span className="font-medium">{a.name}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono text-sm text-foreground tabular-nums">
                      {a.value}
                    </span>{" "}
                    {a.unit}
                  </span>
                </motion.span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
