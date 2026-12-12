"use client";

/*
  NotificationStack: a feed of notifications kept as a neat stack. The newest sits in front with two
  peeking behind it; new ones drop in on top. Hover, focus or tap the stack and it fans out into a list.
  Swipe a card sideways to dismiss it, or clear them all. Self-contained: React only.
*/

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from "react";

export type Notice = {
  id: string | number;
  app: string;
  title: string;
  message: string;
  /** When it arrived (ms since epoch), for "2m ago". */
  at: number;
  unread?: boolean;
  /** Icon inside the coloured tile. */
  icon?: ReactNode;
  /** Tile colour, a CSS colour or gradient. */
  color?: string;
};

export type NotificationStackProps = {
  items: Notice[];
  onDismiss?: (id: Notice["id"]) => void;
  onClear?: () => void;
  /** Called when the stack opens, e.g. to mark everything read. */
  onExpand?: () => void;
  title?: string;
  width?: number;
  theme?: "light" | "dark";
  style?: CSSProperties;
};

const CARD_H = 84;
const GAP = 8;
const PEEK = 3;
const PEEK_Y = 11;
const PEEK_SCALE = 0.05;
const SPRING = "cubic-bezier(0.32, 1.3, 0.42, 1)";
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 5) return "now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

const THEMES = {
  light: { card: "#ffffff", text: "#000000", soft: "#525252", line: "rgba(0,0,0,.12)", shadow: "0 1px 2px rgba(0,0,0,.05), 0 12px 28px -14px rgba(0,0,0,.28)", chip: "#000000", chipText: "#fff" },
  dark: { card: "#000000", text: "#ffffff", soft: "#a3a3a3", line: "rgba(255,255,255,.18)", shadow: "0 1px 0 rgba(255,255,255,.04) inset, 0 14px 30px -14px rgba(0,0,0,.8)", chip: "#ffffff", chipText: "#000" },
};

function Card({
  n,
  pos,
  open,
  now,
  t,
  onDismiss,
}: {
  n: Notice;
  pos: number;
  open: boolean;
  now: number;
  t: (typeof THEMES)["light"];
  onDismiss: (dir: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; t: number; dx: number; v: number } | null>(null);
  const live = open || pos === 0;
  const hidden = !open && pos >= PEEK;
  const reduced = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Arrival: drops in from above, slightly small, and settles.
  useLayoutEffect(() => {
    if (reduced) return;
    el.current?.animate(
      [
        { translate: `0 ${-CARD_H * 0.55}px`, scale: "0.92", opacity: 0 },
        { translate: "0 0", scale: "1", opacity: 1 },
      ],
      { duration: 520, easing: SPRING, composite: "add" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const place = open ? `translateY(${pos * (CARD_H + GAP)}px)` : `translateY(${pos * PEEK_Y}px) scale(${1 - pos * PEEK_SCALE})`;

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!live) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, t: performance.now(), dx: 0, v: 0 };
    if (el.current) el.current.style.transition = "none";
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !el.current) return;
    const now2 = performance.now();
    const dx = e.clientX - d.x;
    d.v = (dx - d.dx) / Math.max(1, now2 - d.t);
    d.t = now2;
    d.dx = dx;
    el.current.style.translate = `${dx}px 0`;
    el.current.style.opacity = String(Math.max(0, 1 - Math.abs(dx) / 220));
  };
  const up = () => {
    const d = drag.current;
    if (!d || !el.current) return;
    drag.current = null;
    const card = el.current;
    card.style.transition = "";
    if (Math.abs(d.dx) > 90 || Math.abs(d.v) > 0.6) {
      const dir = (d.dx || d.v) < 0 ? -1 : 1;
      card.style.translate = `${dir * 440}px 0`;
      card.style.opacity = "0";
      setTimeout(() => onDismiss(dir), 220);
    } else {
      card.style.translate = "0 0";
      card.style.opacity = "";
    }
  };

  return (
    <div
      ref={el}
      role="listitem"
      inert={!live}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        height: CARD_H,
        transform: place,
        transformOrigin: "50% 100%",
        opacity: hidden ? 0 : 1,
        zIndex: 20 - pos,
        transition: reduced ? "none" : `transform 520ms ${SPRING}, opacity 260ms ${EASE}, translate 300ms ${EASE}`,
        background: t.card,
        borderRadius: 18,
        boxShadow: `${t.shadow}, inset 0 0 0 1px ${t.line}`,
        cursor: live ? "grab" : "default",
        touchAction: "pan-y",
        userSelect: "none",
        pointerEvents: live ? "auto" : "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, height: "100%", padding: "0 16px", opacity: live ? 1 : 0, transition: `opacity 200ms ${EASE}` }}>
        <span
          aria-hidden
          style={{
            display: "grid",
            placeItems: "center",
            flex: "none",
            width: 40,
            height: 40,
            borderRadius: 12,
            background: n.color ?? t.chip,
            color: t.chipText,
            boxShadow: `inset 0 0 0 1px ${t.line}`,
          }}
        >
          {n.icon}
        </span>
        <span style={{ display: "grid", gap: 2, minWidth: 0, flex: 1 }}>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, font: "500 11px/1.2 var(--font-sans), sans-serif", letterSpacing: "0.06em", textTransform: "uppercase", color: t.soft }}>
            {n.app}
            <span style={{ display: "flex", alignItems: "center", gap: 7, textTransform: "none", letterSpacing: 0, fontVariantNumeric: "tabular-nums" }}>
              {ago(n.at, now)}
              {n.unread ? (
                <span style={{ position: "relative", width: 8, height: 8 }}>
                  <span style={{ position: "absolute", inset: 0, borderRadius: 9, background: t.text, animation: reduced ? "none" : "ns-ping 1.4s cubic-bezier(0,0,.2,1) infinite" }} />
                  <span style={{ position: "absolute", inset: 0, borderRadius: 9, background: t.text }} />
                  <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Unread</span>
                </span>
              ) : null}
            </span>
          </span>
          <span style={{ font: "600 14px/1.3 var(--font-sans), sans-serif", color: t.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{n.title}</span>
          <span style={{ font: "400 13.5px/1.3 var(--font-sans), sans-serif", color: t.soft, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{n.message}</span>
        </span>
      </div>
    </div>
  );
}

export function NotificationStack({ items, onDismiss, onClear, onExpand, title = "Notifications", width = 380, theme = "light", style }: NotificationStackProps) {
  const t = THEMES[theme];
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const list = useRef<HTMLDivElement>(null);

  // Keep "2m ago" fresh.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => setNow(Date.now()), [items.length]);

  const expand = () => {
    if (open) return;
    setOpen(true);
    setNow(Date.now());
    onExpand?.();
  };
  const blur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
  };
  const clear = () => {
    const cards = [...(list.current?.querySelectorAll<HTMLElement>('[role="listitem"]') ?? [])];
    if (!cards.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return onClear?.();
    cards.forEach((c, i) => c.animate([{ opacity: 1 }, { opacity: 0, scale: "0.9" }], { duration: 220, delay: i * 40, fill: "forwards", easing: EASE }));
    setTimeout(() => onClear?.(), 220 + cards.length * 40);
  };

  const unread = items.filter((n) => n.unread).length;
  const peeking = Math.min(items.length, PEEK);
  const height = items.length === 0 ? CARD_H : open ? items.length * (CARD_H + GAP) - GAP : CARD_H + (peeking - 1) * PEEK_Y;

  return (
    <div style={{ width, display: "grid", gap: 12, fontFamily: "var(--font-sans), sans-serif", ...style }}>
      <style>{"@keyframes ns-ping { 75%, 100% { transform: scale(2.2); opacity: 0 } }"}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 4px" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ font: "600 14px/1 var(--font-sans), sans-serif", color: t.text }}>{title}</span>
          <span aria-live="polite" style={{ font: "600 11px/1 var(--font-sans), sans-serif", padding: "4px 8px", borderRadius: 99, background: t.chip, color: t.chipText, fontVariantNumeric: "tabular-nums" }}>
            {unread ? `${unread} new` : `${items.length} total`}
          </span>
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={!items.length}
          style={{ border: 0, background: "transparent", padding: "6px 8px", borderRadius: 8, font: "500 13px/1 var(--font-sans), sans-serif", color: t.soft, cursor: items.length ? "pointer" : "default", opacity: items.length ? 1 : 0.4 }}
        >
          Clear all
        </button>
      </div>
      <div
        ref={list}
        role="list"
        aria-label={title}
        tabIndex={0}
        onClick={expand}
        onMouseEnter={expand}
        onMouseLeave={() => setOpen(false)}
        onFocus={expand}
        onBlur={blur}
        style={{ position: "relative", height, transition: `height 520ms ${SPRING}`, borderRadius: 18, outline: "none" }}
      >
        {items.map((n, i) => (
          <Card key={n.id} n={n} pos={i} open={open} now={now} t={t} onDismiss={() => onDismiss?.(n.id)} />
        ))}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderRadius: 18,
            border: `1px dashed ${t.line}`,
            color: t.soft,
            font: "500 13.5px/1 var(--font-sans), sans-serif",
            opacity: items.length ? 0 : 1,
            transform: items.length ? "scale(.96)" : "none",
            transition: `opacity 250ms ${EASE}, transform 250ms ${EASE}`,
            pointerEvents: "none",
          }}
        >
          You&apos;re all caught up
        </div>
      </div>
    </div>
  );
}
