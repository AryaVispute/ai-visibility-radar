"use client";

import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";
import { useEffect, useId, useRef, useState } from "react";

export interface HowStep {
  title: string;
  body: string;
  /** Real figures for this step, shown as a small ledger. */
  facts: { value: string; label: string }[];
}

const DWELL_MS = 5000;

/**
 * Three steps in order. They advance on their own while in view; hovering, focusing or
 * picking a step stops that. Reduced motion: no auto-advance.
 */
export function HowItWorks({ steps }: { steps: HowStep[] }) {
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [picked, setPicked] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();
  const id = useId();
  const auto = !reduce && !picked && !held && inView;

  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(
      () => setActive((a) => (a + 1) % steps.length),
      DWELL_MS,
    );
    return () => clearTimeout(t);
  }, [auto, active, steps.length]);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? i - 1
          : null;
    if (next === null) return;
    e.preventDefault();
    const n = (next + steps.length) % steps.length;
    setPicked(true);
    setActive(n);
    document.getElementById(`${id}-tab-${n}`)?.focus();
  };

  const step = steps[active];
  return (
    <div
      ref={ref}
      className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div
        role="tablist"
        aria-orientation="vertical"
        aria-label="How it works"
        className="flex flex-col border-t"
      >
        {steps.map((s, i) => (
          <button
            key={s.title}
            id={`${id}-tab-${i}`}
            role="tab"
            type="button"
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => {
              setPicked(true);
              setActive(i);
            }}
            onKeyDown={(e) => onKey(e, i)}
            className="group relative flex items-baseline gap-4 border-b py-4 text-left"
          >
            <span className="font-mono text-sm tabular-nums text-muted-foreground">
              {i + 1}
            </span>
            <span
              className={
                i === active
                  ? "text-lg font-semibold tracking-tight"
                  : "text-lg tracking-tight text-muted-foreground group-hover:text-foreground"
              }
            >
              {s.title}
            </span>
            {i === active ? (
              <span
                className="absolute inset-x-0 -bottom-px h-px overflow-hidden"
                aria-hidden
              >
                {auto ? (
                  <motion.span
                    key={`${active}-run`}
                    className="block h-px origin-left bg-foreground"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: DWELL_MS / 1000, ease: "linear" }}
                  />
                ) : (
                  <span className="block h-px bg-foreground" />
                )}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${active}`}
        className="min-h-56 rounded-lg border p-6 md:p-8"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <p className="max-w-[52ch] text-[1.0625rem] leading-relaxed">
              {step.body}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-3">
              {step.facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="font-mono text-2xl tabular-nums">{f.value}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
