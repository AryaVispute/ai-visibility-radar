/**
 * Run logs for Radar Actions: one short line per step, stored with the run
 * (`log` jsonb, migration 0008) and printed by the CLI. Never put author names,
 * contact details, drafts or keys in a log line.
 */
export const MAX_LOG_LINES = 400;

/** "14:02:07 Searched 15 queries" (UTC time). */
export function logLine(message: string, at = new Date()): string {
  return `${at.toISOString().slice(11, 19)} ${message.replace(/\s+/g, " ").trim().slice(0, 300)}`;
}

/** Appends lines, keeping the first 50 and the most recent ones when over the cap. */
export function appendLog(existing: readonly string[] | null | undefined, lines: readonly string[]): string[] {
  const all = [...(existing ?? []), ...lines];
  if (all.length <= MAX_LOG_LINES) return all;
  const head = all.slice(0, 50);
  const tail = all.slice(all.length - (MAX_LOG_LINES - 51));
  return [...head, `… ${all.length - head.length - tail.length} lines omitted …`, ...tail];
}

/** Collects lines and forwards each to an optional printer (the CLI's console). */
export class RunLog {
  readonly lines: string[] = [];
  constructor(private readonly print: (m: string) => void = () => {}) {}

  add = (message: string) => {
    this.print(message);
    this.lines.push(logLine(message));
  };

  /** The stored form: capped with appendLog. */
  stored = () => appendLog([], this.lines);
}

/** Postgres "undefined column": a table from before migration 0008. */
export const isMissingColumn = (error: { code?: string } | null | undefined) => error?.code === "42703" || error?.code === "PGRST204";
