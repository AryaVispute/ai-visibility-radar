/** Small fetch helpers shared by the provider clients. Plain fetch, no SDKs. */
import { CALL_TIMEOUT_MS } from "../models";
import { ProviderError } from "./types";

export interface JsonResponse {
  status: number;
  headers: Headers;
  body: unknown;
  latencyMs: number;
}

/** POSTs JSON with the call timeout. Network failures become ProviderErrors. */
export async function postJson(url: string, headers: Record<string, string>, payload: unknown): Promise<JsonResponse> {
  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ProviderError("timeout", `No answer within ${CALL_TIMEOUT_MS / 1000}s`);
    }
    throw new ProviderError("server", `Network error: ${err instanceof Error ? err.message : String(err)}`);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 300) };
  }
  return { status: res.status, headers: res.headers, body, latencyMs: Math.round(performance.now() - started) };
}

/** Retry-After as milliseconds: accepts seconds or an HTTP date. */
export function retryAfterMs(headers: Headers): number | undefined {
  const value = headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

/** A nested value from an unknown JSON body, e.g. dig(body, "error", "message"). */
export function dig(value: unknown, ...path: (string | number)[]): unknown {
  let current = value;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Error message from a JSON error body, trimmed for storage. */
export function errorMessage(body: unknown, status: number): string {
  const message = asString(dig(body, "error", "message")) || asString(dig(body, "message")) || asString(dig(body, "raw"));
  return `HTTP ${status}${message ? `: ${message.slice(0, 300)}` : ""}`;
}

/** Maps a non-2xx status to an error kind; providers refine 429s themselves. */
export function kindForStatus(status: number): "rate_limit" | "server" | "other" {
  if (status === 429) return "rate_limit";
  if (status >= 500) return "server";
  return "other";
}

/** Models without web search can still write links into their answers; keep those as cited URLs. */
export function urlsInText(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>()"'`\]]+/g) ?? [];
  const urls = new Set<string>();
  for (const raw of found) {
    const trimmed = raw.replace(/[.,;:!?*_]+$/, "");
    try {
      urls.add(new URL(trimmed).toString());
    } catch {
      // not a URL after all
    }
  }
  return [...urls].slice(0, 20);
}

/** Removes <think>…</think> blocks some open models put before the answer. */
export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

export function mergeUrls(...lists: string[][]): string[] {
  return [...new Set(lists.flat())].slice(0, 20);
}
