/** Admin-only: what a run did, one line per step, as stored with the run. */
export function RunLogDetails({ lines }: { lines: string[] | undefined }) {
  if (!lines?.length) return <p className="text-sm text-muted-foreground">No log stored for this run (runs from before migration 0008 have none).</p>;
  return (
    <details>
      <summary className="cursor-pointer text-sm">
        Show <span className="num">{lines.length}</span> log lines
      </summary>
      <pre className="num mt-3 max-h-96 overflow-auto rounded-md border p-3 text-xs leading-relaxed whitespace-pre-wrap">{lines.join("\n")}</pre>
    </details>
  );
}
