import { isAdmin } from "@/lib/admin";
import { getCommunity, getCommunityDrafts } from "@/lib/actions/community/read";
import { communityCsv } from "@/lib/actions/community/report";

/** GET /actions/community/export → every thread as CSV. Reply drafts only for admins. */
export async function GET() {
  const { result, from } = await getCommunity();
  const drafts = (await isAdmin()) ? await getCommunityDrafts(result.meta.id, from) : null;
  const date = (result.meta.finishedAt ?? result.meta.startedAt).slice(0, 10);
  return new Response(communityCsv(result.threads, drafts?.drafts ?? null), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aeroleads-community-threads-${date}${drafts ? "-admin" : ""}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
