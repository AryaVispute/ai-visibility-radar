import type { Metadata } from "next";
import { PageHeader } from "@/components/dashboard/page-header";
import { PromptTable } from "@/components/dashboard/prompt-table";
import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { getPrompts } from "@/lib/data";

export const metadata: Metadata = { title: "Prompts" };

export default async function PromptsPage() {
  const [prompts, admin] = await Promise.all([getPrompts(), isAdmin()]);
  return (
    <div className="space-y-8">
      <PageHeader
        title="Prompts"
        description={
          isDemoData()
            ? "The buyer questions asked to every model on each run. In demo mode, changes last until the server restarts."
            : "The buyer questions asked to every model on each run."
        }
      />
      <PromptTable initialPrompts={prompts} isAdmin={admin} />
    </div>
  );
}
