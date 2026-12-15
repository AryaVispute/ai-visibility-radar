"use client";

import { MotionConfig } from "motion/react";

/** Motion skips transform and layout animations when the visitor prefers reduced motion. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
