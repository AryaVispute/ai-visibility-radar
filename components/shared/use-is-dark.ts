"use client";

import { useTheme } from "next-themes";

/** True when the resolved theme is dark. False during SSR and first paint. */
export function useIsDark(): boolean {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark";
}
