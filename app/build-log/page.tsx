import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { Markdown } from "@/components/shared/highlighted-response";
import { loadBuildLog } from "@/lib/build-log-source";
import { REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Build log",
  description: "Every prompt used to build AI Visibility Radar with Claude Code, verbatim, with a summary of what was done.",
};

export default async function BuildLogPage() {
  const entries = await loadBuildLog();
  const words = entries.reduce((n, e) => n + e.promptWords, 0);
  return (
    <>
      <SiteHeader />
      <main id="main" className="px-5 pb-24 pt-12 md:px-10 md:pt-20">
        <header className="max-w-[68ch] space-y-5">
          <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">Build log</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            This tool was built with Claude Code from a series of written prompts. Below is the complete history: each prompt exactly as it was given, and a
            short summary of what was built in response. Secret values were never written into it.
          </p>
          <p className="text-sm text-muted-foreground">
            <span className="num text-foreground">{entries.length}</span> prompts, <span className="num text-foreground">{words.toLocaleString("en-US")}</span> words.
            Source: <a href={`${REPO_URL}/blob/main/PROMPTS.md`} className="text-foreground underline underline-offset-4">PROMPTS.md on GitHub</a>.{" "}
            <Link href="/report" className="text-foreground underline underline-offset-4">Read the report</Link>.
          </p>
        </header>

        <ol className="mt-14 max-w-5xl border-t">
          {entries.map((e) => (
            <li key={e.number} className="border-b">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-baseline gap-4 py-5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:gap-6 [&::-webkit-details-marker]:hidden">
                  <span className="num w-8 shrink-0 text-right text-sm text-muted-foreground">{e.number}</span>
                  <span className="min-w-0 flex-1 font-medium leading-snug">{e.title}</span>
                  <span className="num hidden shrink-0 text-xs text-muted-foreground sm:inline">{e.promptWords} words</span>
                  <ChevronDown aria-hidden className="size-4 shrink-0 self-center transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="max-w-[90ch] space-y-8 pb-8 pl-12 md:pl-14">
                  <section aria-label={`Summary of prompt ${e.number}`} className="min-w-0">
                    <h2 className="mb-3 text-xs text-muted-foreground">What was done</h2>
                    {e.summary ? <Markdown text={e.summary} headingOffset={2} className="text-sm" /> : <p className="text-sm text-muted-foreground">No summary recorded.</p>}
                  </section>
                  <section aria-label={`Prompt ${e.number}`} className="min-w-0">
                    <h2 className="mb-3 text-xs text-muted-foreground">Prompt, verbatim</h2>
                    <Markdown text={e.prompt} headingOffset={2} className="text-sm [&_pre]:overflow-x-auto [&_pre]:text-[12px]" />
                  </section>
                </div>
              </details>
            </li>
          ))}
        </ol>
      </main>
      <SiteFooter />
    </>
  );
}
