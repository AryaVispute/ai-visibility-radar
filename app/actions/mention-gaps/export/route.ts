import { isAdmin } from "@/lib/admin";
import { gapsCsv } from "@/lib/actions/mention-gaps/report";
import { getGapPrivates, getMentionGaps } from "@/lib/actions/mention-gaps/read";

/** GET /actions/mention-gaps/export → every checked page as CSV. Authors, contact links and drafts only for admins. */
export async function GET() {
  const { result, from } = await getMentionGaps();
  const priv = (await isAdmin()) ? await getGapPrivates(result.meta.id, from) : null;
  const date = (result.meta.finishedAt ?? result.meta.startedAt).slice(0, 10);
  return new Response(gapsCsv(result.pages, priv?.privates ?? null), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aeroleads-mention-gaps-${date}${priv ? "-admin" : ""}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
