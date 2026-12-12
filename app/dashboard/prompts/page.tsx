import type { Metadata } from "next";
import { PageHeader } from "@/components/dashboard/page-header";
import { PromptTable } from "@/components/dashboard/prompt-table";
import { getPrompts } from "@/lib/data";

export const metadata: Metadata = { title: "Prompts" };

export default async function PromptsPage() {
  const prompts = await getPrompts();
  return (
    <div className="space-y-8">
      <PageHeader
        title="Prompts"
        description="The buyer questions asked to every model on each run. Changes here are kept in this browser tab only until the backend is connected."
      />
      <PromptTable initialPrompts={prompts} />
    </div>
  );
}
