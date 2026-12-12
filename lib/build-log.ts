/**
 * Parses PROMPTS.md (the complete prompt history) into entries for /build-log.
 * Format: "## <n>" headings; everything before the first "**Summary" line is
 * the prompt (verbatim, often in a code fence), the rest is the summary. Pure.
 */
export interface BuildLogEntry {
  number: number;
  /** One line to show while the entry is collapsed. */
  title: string;
  /** The prompt as Markdown (code fences kept). */
  prompt: string;
  /** What was done, as Markdown. */
  summary: string;
  /** Words in the prompt, a rough size cue. */
  promptWords: number;
}

const FENCE = /^```[\w-]*\s*$/;

function firstLine(markdown: string): string {
  const line =
    markdown
      .split("\n")
      .map((l) => l.trim())
      // Skip fences, labels and redacted KEY=<redacted> lines (secrets never appear in the log).
      .find((l) => l && !FENCE.test(l) && !/^\*\*(Prompt|Follow-up)/i.test(l) && !/^<\/?pasted/.test(l) && !/^[A-Z][A-Z0-9_]*=/.test(l)) ?? "";
  const clean = line.replace(/^#+\s*|^[-*]\s+|\*\*/g, "").trim();
  return clean.length > 110 ? `${clean.slice(0, 109).trimEnd()}…` : clean;
}

export function parseBuildLog(markdown: string): BuildLogEntry[] {
  const parts = markdown.split(/^## (\d+)\s*$/m);
  const entries: BuildLogEntry[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const number = Number(parts[i]);
    const body = parts[i + 1].replace(/\n---\s*$/, "").trim();
    const at = body.search(/^\*\*Summary[.:]?\*\*[.:]?/m);
    const prompt = (at >= 0 ? body.slice(0, at) : body).replace(/^\*\*Prompt \(verbatim\):\*\*\s*/m, "").trim();
    const summary = at >= 0 ? body.slice(at).replace(/^\*\*Summary[.:]?\*\*[.:]?\s*/, "").trim() : "";
    entries.push({
      number,
      title: firstLine(prompt) || `Prompt ${number}`,
      prompt,
      summary,
      promptWords: prompt.replace(/```[\w-]*/g, "").split(/\s+/).filter(Boolean).length,
    });
  }
  return entries;
}
