"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Counts from 0 to `value` once, when it scrolls into view. The server renders the final
 * number (crawlers, no-JS and reduced-motion visitors see it as is); screen readers always get it.
 */
export function CountUp({
  value,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState<number | null>(null);
  const final = `${value.toFixed(decimals)}${suffix}`;

  // Below the fold, start from 0 so the count is seen; already-visible numbers stay put until counted.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!reduce && !inView) setShown(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  useEffect(() => {
    if (reduce || !inView) return;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: setShown,
      onComplete: () => setShown(null),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);

  return (
    <span ref={ref}>
      <span aria-hidden>
        {shown === null ? final : `${shown.toFixed(decimals)}${suffix}`}
      </span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
