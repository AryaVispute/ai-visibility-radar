"use client";

/*
  PinnedSteps: a feature section for scrolling through. The visual stays pinned on one side and changes
  with each step as the steps scroll past on the other; a rolling counter and a progress line keep your
  place. Under the breakpoint it becomes a plain list with each visual above its text.
  Self-contained: React only.
*/

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type Step = { title: string; body?: ReactNode; visual: ReactNode; eyebrow?: string };

export type PinnedStepsProps = {
  steps: Step[];
  /** Which side the pinned visual sits on. */
  side?: "left" | "right";
  /** px: where the visual pins (clear your header). */
  top?: number;
  /** Visual panel height (any CSS length). */
  height?: string;
  /** Accent for the progress line and counter. */
  accent?: string;
  /** Muted text colour for steps not in focus. */
  muted?: string;
  /** Below this width (px) it stacks. */
  breakpoint?: number;
  onStep?: (index: number) => void;
  className?: string;
  style?: CSSProperties;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function Digit({ d, accent }: { d: number; accent: string }) {
  return (
    <span style={{ display: "inline-block", height: "1em", overflow: "hidden", lineHeight: 1, verticalAlign: "top" }}>
      <span className="ps-digit" style={{ display: "block", transform: `translateY(${-d}em)`, transition: "transform .6s cubic-bezier(.32,.72,0,1)", color: accent }}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} style={{ display: "block", height: "1em" }}>
            {i}
          </span>
        ))}
      </span>
    </span>
  );
}

export function PinnedSteps({
  steps,
  side = "right",
  top = 96,
  height = "min(72vh, 620px)",
  accent = "currentColor",
  muted = "rgba(127,127,127,.55)",
  breakpoint = 900,
  onStep,
  className,
  style,
}: PinnedStepsProps) {
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const line = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);
  const [wide, setWide] = useState(true);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    const mq = matchMedia(`(min-width: ${breakpoint}px)`);
    const f = () => setWide(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [breakpoint]);

  useEffect(() => {
    let raf = 0;
    let cur = -1;
    const measure = () => {
      raf = 0;
      const mid = innerHeight * 0.5;
      let idx = 0;
      items.current.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top < mid) idx = i;
      });
      if (idx !== cur) {
        cur = idx;
        setActive(idx);
        onStepRef.current?.(idx);
      }
      const first = items.current[0];
      const last = items.current[items.current.length - 1];
      if (first && last && line.current) {
        const a = first.getBoundingClientRect().top;
        const b = last.getBoundingClientRect().top + last.offsetHeight * 0.5;
        line.current.style.transform = `scaleY(${clamp((mid - a) / Math.max(1, b - a)).toFixed(4)})`;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", kick);
      removeEventListener("resize", kick);
    };
  }, [steps.length, wide]);

  const n = steps.length;
  const pad = (i: number) => String(i + 1).padStart(2, "0");

  if (!wide) {
    return (
      <div className={className} style={{ display: "grid", gap: 56, ...style }}>
        {steps.map((s, i) => (
          <div key={i} ref={(el) => void (items.current[i] = el)}>
            <div style={{ position: "relative", aspectRatio: "4 / 3", borderRadius: 18, overflow: "hidden" }}>{s.visual}</div>
            <p style={{ margin: "20px 0 0", font: "500 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace", letterSpacing: ".12em", opacity: 0.6 }}>
              {pad(i)} / {String(n).padStart(2, "0")}
              {s.eyebrow ? ` · ${s.eyebrow.toUpperCase()}` : ""}
            </p>
            <h3 style={{ margin: "10px 0 0", fontSize: 26, lineHeight: 1.1, fontWeight: 800, letterSpacing: "-0.03em" }}>{s.title}</h3>
            {s.body ? <div style={{ marginTop: 10, opacity: 0.72, lineHeight: 1.6 }}>{s.body}</div> : null}
          </div>
        ))}
      </div>
    );
  }

  const textCol = (
    <div style={{ position: "relative", paddingLeft: 28 }}>
      {/* Progress line. */}
      <span aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1, background: muted, opacity: 0.4 }} />
      <span
        ref={line}
        aria-hidden
        style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1, background: accent, transformOrigin: "50% 0", transform: "scaleY(0)" }}
      />
      {steps.map((s, i) => {
        const on = i === active;
        return (
          <div
            key={i}
            ref={(el) => void (items.current[i] = el)}
            aria-current={on ? "step" : undefined}
            style={{ minHeight: "62vh", display: "flex", flexDirection: "column", justifyContent: "center", paddingBlock: 40 }}
          >
            <p style={{ margin: 0, font: "500 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace", letterSpacing: ".14em", color: on ? accent : muted, transition: "color .4s" }}>
              {pad(i)}
              {s.eyebrow ? ` · ${s.eyebrow.toUpperCase()}` : ""}
            </p>
            <h3
              style={{
                margin: "14px 0 0",
                fontSize: "clamp(1.6rem, 2.6vw, 2.4rem)",
                lineHeight: 1.04,
                fontWeight: 800,
                letterSpacing: "-0.035em",
                color: on ? undefined : muted,
                transition: "color .4s",
              }}
            >
              {s.title}
            </h3>
            {s.body ? (
              <div style={{ marginTop: 14, maxWidth: "44ch", lineHeight: 1.6, opacity: on ? 0.75 : 0.35, transition: "opacity .4s" }}>{s.body}</div>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const visualCol = (
    <div style={{ position: "sticky", top, height, alignSelf: "start", marginBlock: `calc((62vh - ${height}) / 2)` }}>
      <div style={{ position: "relative", height: "100%", borderRadius: 22, overflow: "hidden", isolation: "isolate" }}>
        <style>{"@media (prefers-reduced-motion: reduce) { .ps-visual { transform: none !important; filter: none !important; transition: opacity .2s !important } .ps-digit { transition: none !important } }"}</style>
        {steps.map((s, i) => {
          const on = i === active;
          const before = i < active;
          return (
            <div
              key={i}
              className="ps-visual"
              aria-hidden={!on}
              style={{
                position: "absolute",
                inset: 0,
                opacity: on ? 1 : 0,
                transform: on ? "none" : `translateY(${before ? -28 : 28}px) scale(.97)`,
                filter: on ? "none" : "blur(8px)",
                transition: "opacity .55s cubic-bezier(.32,.72,0,1), transform .7s cubic-bezier(.32,.72,0,1), filter .55s",
                zIndex: on ? 1 : 0,
              }}
            >
              {s.visual}
            </div>
          );
        })}
        {/* Counter. */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            zIndex: 2,
            [side === "right" ? "right" : "left"]: 18,
            top: 16,
            padding: "7px 10px",
            borderRadius: 999,
            background: "rgba(0,0,0,.42)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            color: "#fff",
            font: "500 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace",
            letterSpacing: ".08em",
            display: "flex",
            gap: 0,
          }}
        >
          <Digit d={Math.floor((active + 1) / 10)} accent="#fff" />
          <Digit d={(active + 1) % 10} accent="#fff" />
          <span style={{ opacity: 0.55 }}>&nbsp;/ {String(n).padStart(2, "0")}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={root} className={className} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.15fr)", gap: "clamp(32px, 6vw, 96px)", ...style }}>
      {side === "right" ? (
        <>
          {textCol}
          {visualCol}
        </>
      ) : (
        <>
          {visualCol}
          {textCol}
        </>
      )}
    </div>
  );
}
