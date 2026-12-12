import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseBuildLog, type BuildLogEntry } from "./build-log";

/** PROMPTS.md, read at build time (the page is static). */
export async function loadBuildLog(): Promise<BuildLogEntry[]> {
  "use cache";
  return parseBuildLog(await readFile(path.join(process.cwd(), "PROMPTS.md"), "utf8"));
}
