import type { Model, Provider } from "./types";
/** Display formatting helpers. UTC everywhere so server and client agree. */

export function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

/** Signed change in percentage points, e.g. "+1.5 pts". */
export function pts(delta: number, digits = 1): string {
  const v = delta * 100;
  const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
  return `${sign}${Math.abs(v).toFixed(digits)} pts`;
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return shortFmt.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return `${timeFmt.format(new Date(iso))} UTC`;
}

export function formatDuration(startIso: string, endIso: string | null): string {
  if (!endIso) return "—";
  const s = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

export function formatUsd(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function formatMs(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** A share that may be missing (no observations): "—" instead of 0%. */
export function pctOrDash(value: number | null, digits = 1): string {
  return value === null ? "—" : pct(value, digits);
}

export function ordinalPosition(position: number | null, digits = 1): string {
  return position === null ? "—" : `#${position.toFixed(digits)}`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Label for answers pasted from consumer apps, so they're never mistaken for API data. */
export const MANUAL_LABEL = "Manual — free web app, sampled";

const PROVIDER_NAMES: Record<Provider, string> = {
  openrouter: "OpenRouter",
  google: "Google AI Studio",
  groq: "Groq",
  manual: "Manual entry",
};

export function providerName(provider: Provider): string {
  return PROVIDER_NAMES[provider];
}

/** A model's name for charts and lists; manual models say so. */
export function modelName(model: Pick<Model, "displayName" | "provider">): string {
  return model.provider === "manual" ? `${model.displayName}, manual sample` : model.displayName;
}

export function formatTokens(tokensIn: number | null, tokensOut: number | null): string | null {
  if (tokensIn === null && tokensOut === null) return null;
  return `${(tokensIn ?? 0).toLocaleString("en-US")} in, ${(tokensOut ?? 0).toLocaleString("en-US")} out`;
}
