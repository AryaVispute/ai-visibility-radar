"use client";

/*
  RunningHead: the line at the top of a printed page, for the web. Once you're past the opening, a slim
  bar shows the publication's name, the section you're reading and a folio ("03 / 06"). When the section
  changes, its title and number roll over like a mechanical counter, up or down with your scroll. A
  hairline under the bar fills as you read the section. Click the title for a contents menu.
  Sections are marked with data-chapter="Title", like ChapterRail. Self-contained: React only.
*/

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

export type RunningHeadProps = {
  /** Publication or page name, on the left. */
  title: string;
  /** Attribute that marks sections and holds their titles. */
  attribute?: string;
  /** Distance from the top of the window, px (to sit under a fixed navbar). */
  top?: number;
  /** Appears once you've scrolled this fraction of a screen. */
  showAfter?: number;
  /** Text colour. */
  color?: string;
  /** Bar background (translucent works best). */
  background?: string;
  /** Hairline and progress colours. */
  rule?: string;
  progress?: string;
  fontFamily?: string;
  monoFamily?: string;
  maxWidth?: number;
  zIndex?: number;
};

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const HEIGHT = 46;

/* Text that rolls to its new value: up when moving forward, down when going back. */
function Roll({ value, dir, style }: { value: string; dir: number; style?: CSSProperties }) {
  const [items, setItems] = useState([{ k: 0, v: value }]);
  const nodes = useRef(new Map<number, HTMLSpanElement>());
  const key = useRef(0);

  useEffect(() => {
    setItems((it) => (it[it.length - 1]!.v === value ? it : [it[it.length - 1]!, { k: ++key.current, v: value }]));
  }, [value]);

  useLayoutEffect(() => {
    if (items.length < 2) return;
    const old = items[0]!;
    const cur = items[1]!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const opts = { duration: reduced ? 0 : 560, easing: EASE, fill: "both" as const };
    nodes.current.get(cur.k)?.animate(
      [{ transform: `translateY(${dir * 100}%)`, opacity: 0, filter: "blur(3px)" }, { transform: "none", opacity: 1, filter: "none" }],
      opts,
    );
    const out = nodes.current.get(old.k)?.animate(
      [{ transform: "none", opacity: 1 }, { transform: `translateY(${-dir * 100}%)`, opacity: 0, filter: "blur(3px)" }],
      opts,
    );
    const done = () => setItems((it) => it.filter((i) => i.k !== old.k));
    if (out) out.onfinish = done;
    else done();
  }, [items, dir]);

  return (
    <span style={{ display: "inline-grid", overflow: "hidden", verticalAlign: "bottom", ...style }}>
      {items.map((i) => (
        <span
          key={i.k}
          ref={(el) => void (el ? nodes.current.set(i.k, el) : nodes.current.delete(i.k))}
          style={{ gridArea: "1 / 1", whiteSpace: "nowrap" }}
        >
          {i.v}
        </span>
      ))}
    </span>
  );
}

export function RunningHead({
  title,
  attribute = "data-chapter",
  top = 0,
  showAfter = 0.7,
  color = "#111",
  background = "rgba(255,255,255,0.78)",
  rule = "rgba(0,0,0,0.12)",
  progress = "#111",
  fontFamily = "inherit",
  monoFamily = "ui-monospace, SFMono-Regular, Menlo, monospace",
  maxWidth = 1200,
  zIndex = 45,
}: RunningHeadProps) {
  const [sections, setSections] = useState<{ el: HTMLElement; name: string }[]>([]);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const last = useRef(0);

  useEffect(() => {
    const find = () =>
      setSections(
        [...document.querySelectorAll<HTMLElement>(`[${attribute}]`)].map((el) => ({ el, name: el.getAttribute(attribute) ?? "" })),
      );
    find();
    addEventListener("resize", find);
    return () => removeEventListener("resize", find);
  }, [attribute]);

  useEffect(() => {
    if (!sections.length) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = top + HEIGHT + 8;
      let i = 0;
      sections.forEach((s, k) => {
        if (s.el.getBoundingClientRect().top <= line) i = k;
      });
      const r = sections[i]!.el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height)));
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      if (i !== last.current) {
        setDir(i > last.current ? 1 : -1);
        last.current = i;
        setIndex(i);
      }
      setVisible(scrollY > innerHeight * showAfter);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [sections, top, showAfter]);

  // Close the menu on Escape, outside clicks, or when the bar hides.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);

  const go = useCallback(
    (i: number) => {
      const el = sections[i]?.el;
      if (!el) return;
      const y = el.getBoundingClientRect().top + scrollY - top - HEIGHT + 1;
      scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      setOpen(false);
    },
    [sections, top],
  );

  if (!sections.length) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const mono: CSSProperties = { fontFamily: monoFamily, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase" };

  return (
    <div
      ref={root}
      style={{
        position: "fixed",
        top,
        left: 0,
        right: 0,
        zIndex,
        color,
        fontFamily,
        transform: visible ? "none" : "translateY(-110%)",
        opacity: visible ? 1 : 0,
        transition: `transform .6s ${EASE}, opacity .4s`,
        pointerEvents: visible ? "auto" : "none",
      }}
    >
      <div style={{ background, backdropFilter: "blur(14px) saturate(1.4)", WebkitBackdropFilter: "blur(14px) saturate(1.4)", borderBottom: `1px solid ${rule}`, position: "relative" }}>
        <div
          style={{
            maxWidth,
            margin: "0 auto",
            height: HEIGHT,
            padding: "0 24px",
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            gap: 16,
          }}
        >
          <span style={{ ...mono, opacity: 0.55, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
          <button
            type="button"
            aria-expanded={open}
            aria-haspopup="true"
            onClick={() => setOpen((o) => !o)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              border: 0,
              background: "none",
              color: "inherit",
              font: "inherit",
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: "-0.01em",
              cursor: "pointer",
              padding: "6px 10px",
              borderRadius: 8,
            }}
          >
            <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Section: </span>
            <Roll value={sections[index]?.name ?? ""} dir={dir} />
            <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" style={{ opacity: 0.5, transition: `transform .3s ${EASE}`, transform: open ? "rotate(180deg)" : "none" }}>
              <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
          <span aria-hidden style={{ ...mono, justifySelf: "end", display: "inline-flex", gap: 6 }}>
            <Roll value={pad(index + 1)} dir={dir} />
            <span style={{ opacity: 0.4 }}>/ {pad(sections.length)}</span>
          </span>
        </div>
        <span
          ref={bar}
          aria-hidden
          style={{ position: "absolute", left: 0, right: 0, bottom: -1, height: 1, background: progress, transformOrigin: "0 50%", transform: "scaleX(0)" }}
        />
      </div>

      {/* Contents menu */}
      <div
        style={{
          position: "absolute",
          top: HEIGHT + 8,
          left: "50%",
          width: 300,
          marginLeft: -150,
          padding: 6,
          borderRadius: 14,
          background,
          backdropFilter: "blur(14px) saturate(1.4)",
          WebkitBackdropFilter: "blur(14px) saturate(1.4)",
          border: `1px solid ${rule}`,
          boxShadow: "0 24px 60px -20px rgba(0,0,0,.35)",
          transformOrigin: "50% 0",
          transform: open ? "none" : "translateY(-6px) scale(.98)",
          opacity: open ? 1 : 0,
          visibility: open ? "visible" : "hidden",
          transition: `transform .35s ${EASE}, opacity .25s, visibility .35s`,
        }}
      >
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {sections.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                aria-current={i === index ? "location" : undefined}
                onClick={() => go(i)}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "baseline",
                  gap: 14,
                  padding: "9px 12px",
                  border: 0,
                  borderRadius: 9,
                  background: i === index ? "rgba(127,127,127,.14)" : "none",
                  color: "inherit",
                  font: "inherit",
                  fontSize: 14,
                  fontWeight: i === index ? 600 : 400,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span style={{ ...mono, fontSize: 10, opacity: 0.45 }}>{pad(i + 1)}</span>
                {s.name}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
