"use client";

/*
  FitTitle: a hero headline set to fill its container's width exactly, at any size. The letters near
  your cursor stretch taller, like keys pressed up from below, and the whole line squashes down onto
  its baseline as you scroll past it. Letters rise into place on load. Self-contained: React only.
*/

import { useEffect, useRef, type CSSProperties, type ElementType } from "react";

export type FitTitleProps = {
  text: string;
  as?: ElementType;
  /** How much taller the letter under the cursor gets: 0.6 = 60%. 0 turns it off. */
  stretch?: number;
  /** Letters affected either side of the cursor, roughly. */
  reach?: number;
  /** How flat the title gets as it scrolls away: 0.3 = 30% of its height. 1 turns it off. */
  squash?: number;
  /** Letters rise into place on load. */
  intro?: boolean;
  color?: string;
  fontFamily?: string;
  fontWeight?: number;
  /** em. */
  letterSpacing?: number;
  className?: string;
  style?: CSSProperties;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function FitTitle({
  text,
  as: Tag = "h1",
  stretch = 0.55,
  reach = 2.2,
  squash = 0.3,
  intro = true,
  color = "currentColor",
  fontFamily = "inherit",
  fontWeight = 900,
  letterSpacing = -0.055,
  className,
  style,
}: FitTitleProps) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const letters = [...text];

  useEffect(() => {
    const el = box.current;
    const ln = line.current;
    if (!el || !ln) return;
    const spans = [...ln.querySelectorAll<HTMLSpanElement>("[data-l]")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = spans.length;
    const cur = spans.map((): number => (intro && !reduced ? 0 : 1));
    const vel = spans.map(() => 0);
    const born = performance.now();
    let centers: number[] = [];
    let px: number | null = null;
    let raf = 0;
    let fs = 100;
    let sq = 1;

    // Fit: measure at 100px, then scale the font size to the box.
    const fit = () => {
      ln.style.fontSize = "100px";
      const natural = ln.scrollWidth;
      fs = Math.max(8, (100 * el.clientWidth) / Math.max(1, natural));
      ln.style.fontSize = `${fs}px`;
      el.style.paddingTop = `${(fs * 0.72 * stretch).toFixed(1)}px`;
      centers = spans.map((s) => s.offsetLeft + s.offsetWidth / 2);
      kick();
    };

    const frame = (now: number) => {
      const r = el.getBoundingClientRect();
      // Squash: from when the title's top reaches the top of the screen, until it has gone.
      const goSq = squash >= 1 || reduced ? 1 : 1 - (1 - squash) * clamp(-r.top / Math.max(1, r.height * 0.9));
      sq += (goSq - sq) * 0.25;
      ln.style.transform = `scaleY(${sq.toFixed(4)})`;

      let moving = Math.abs(goSq - sq) > 0.001;
      const w = fs * 0.55 * reach;
      for (let i = 0; i < n; i++) {
        const started = !intro || reduced || now - born > 120 + i * 45;
        if (!started) moving = true; // still waiting for its turn to rise
        let goal: number = started ? 1 : 0;
        if (started && px !== null && stretch > 0) {
          const d = (px - (centers[i] ?? 0)) / w;
          goal = 1 + stretch * Math.exp(-d * d);
        }
        if (reduced) cur[i] = goal;
        else {
          vel[i] = ((vel[i] ?? 0) + (goal - (cur[i] ?? 0)) * 0.12) * 0.72;
          cur[i] = (cur[i] ?? 0) + (vel[i] ?? 0);
        }
        if (Math.abs(goal - (cur[i] ?? 0)) > 0.001 || Math.abs(vel[i] ?? 0) > 0.001) moving = true;
        spans[i]!.style.transform = `scaleY(${Math.max(0, cur[i] ?? 0).toFixed(4)})`;
      }
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      px = e.clientX - ln.getBoundingClientRect().left;
      kick();
    };
    const onLeave = () => {
      px = null;
      kick();
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    document.fonts?.ready.then(fit);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    addEventListener("scroll", kick, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      removeEventListener("scroll", kick);
    };
  }, [text, stretch, reach, squash, intro]);

  return (
    <div ref={box} className={className} style={{ width: "100%", ...style }}>
      <Tag aria-label={text} style={{ margin: 0, font: "inherit", lineHeight: 0 }}>
        <span
          ref={line}
          aria-hidden
          style={{
            position: "relative",
            display: "inline-block",
            whiteSpace: "pre",
            lineHeight: 0.78,
            color,
            fontFamily,
            fontWeight,
            letterSpacing: `${letterSpacing}em`,
            transformOrigin: "50% 100%",
            willChange: "transform",
          }}
        >
          {letters.map((ch, i) => (
            <span key={i} data-l style={{ display: "inline-block", transformOrigin: "50% 100%", transform: intro ? "scaleY(0)" : undefined, willChange: "transform" }}>
              {ch === " " ? " " : ch}
            </span>
          ))}
        </span>
      </Tag>
    </div>
  );
}
