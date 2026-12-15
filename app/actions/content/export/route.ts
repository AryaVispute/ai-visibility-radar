import { isAdmin } from "@/lib/admin";
import { getContent, getContentDrafts } from "@/lib/actions/content/read";
import { topicsCsv } from "@/lib/actions/content/report";

/** GET /actions/content/export → every topic with its score parts as CSV. Draft counts only for admins. */
export async function GET() {
  const { result, from } = await getContent();
  const drafts = (await isAdmin()) ? await getContentDrafts(result.meta.id, from) : null;
  const date = (result.meta.finishedAt ?? result.meta.startedAt).slice(0, 10);
  return new Response(topicsCsv(result.topics, drafts?.drafts ?? null), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aeroleads-content-topics-${date}${drafts ? "-admin" : ""}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
