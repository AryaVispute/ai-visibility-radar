import { toCsv } from "@/lib/actions/index-audit/issues";
import { getIndexAudit } from "@/lib/actions/index-audit/read";

/** GET /actions/index-health/export → every checked URL with its facts and issues, as CSV. */
export async function GET() {
  const { result } = await getIndexAudit();
  const date = (result.meta.finishedAt ?? result.meta.startedAt).slice(0, 10);
  return new Response(toCsv(result.pages), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aeroleads-index-audit-${date}.csv"`,
    },
  });
}
