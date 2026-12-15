"use client";

import { useState } from "react";
import { FORMAT_SPEC } from "@/lib/actions/content/drafts";
import type { CalendarItem } from "@/lib/actions/content/types";
import { formatWeight } from "@/lib/actions/content/weights";
import type { Weights } from "@/lib/actions/content/types";
import { formatDate } from "@/lib/format";

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const rate = (i: CalendarItem) => (i.draft.views ? (i.draft.clicks ?? 0) / i.draft.views : null);

/**
 * Admin only. The next 14 days of planned posts, approved drafts without a date
 * (best format weight × quality first), and what's been published with its results.
 */
export function ContentCalendar({ items, weights }: { items: CalendarItem[]; weights: Weights }) {
  const [today] = useState(() => iso(new Date()));
  const start = new Date(`${today}T00:00:00Z`);
  const days = Array.from({ length: 14 }, (_, i) => iso(new Date(start.getTime() + i * DAY)));
  const approved = items.filter((i) => i.draft.review === "approved");
  const scheduled = approved.filter((i) => i.draft.scheduledFor);
  const overdue = scheduled.filter((i) => i.draft.scheduledFor! < today);
  const unscheduled = approved
    .filter((i) => !i.draft.scheduledFor)
    .sort((a, b) => (b.draft.quality ?? 0) * formatWeight(weights, b.draft.format) - (a.draft.quality ?? 0) * formatWeight(weights, a.draft.format));
  const published = items.filter((i) => i.draft.review === "published").sort((a, b) => (b.draft.publishedAt ?? "").localeCompare(a.draft.publishedAt ?? ""));
  const entry = (i: CalendarItem) => (
    <span>
      {FORMAT_SPEC[i.draft.format].name}: {i.topicLabel}
    </span>
  );

  return (
    <div className="space-y-6">
      <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-7" aria-label="Next 14 days">
        {days.map((d) => {
          const due = scheduled.filter((i) => i.draft.scheduledFor === d);
          return (
            <li key={d} className="min-h-24 space-y-1 bg-background p-2 text-xs">
              <p className={d === today ? "font-semibold" : "text-muted-foreground"}>
                {new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}
              </p>
              {due.map((i) => (
                <p key={i.draft.id} className="border-l-2 border-foreground pl-1.5 leading-snug">
                  {entry(i)}
                </p>
              ))}
            </li>
          );
        })}
      </ol>

      {overdue.length ? (
        <div className="space-y-1 text-sm">
          <h3 className="font-medium">Past their date, not marked as published</h3>
          <ul className="space-y-0.5 text-muted-foreground">
            {overdue.map((i) => (
              <li key={i.draft.id}>
                {formatDate(i.draft.scheduledFor!)}: {entry(i)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-1 text-sm">
        <h3 className="font-medium">Approved, no date yet</h3>
        {unscheduled.length ? (
          <ul className="space-y-0.5 text-muted-foreground">
            {unscheduled.map((i) => (
              <li key={i.draft.id}>
                {entry(i)} (quality <span className="num">{i.draft.quality}</span>)
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nothing waiting. Approve a draft below, then pick a date for it.</p>
        )}
      </div>

      <div className="space-y-2 text-sm">
        <h3 className="font-medium">Published</h3>
        {published.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-1.5 pr-3 font-normal">Post</th>
                  <th scope="col" className="py-1.5 pr-3 font-normal">Date</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Views</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Clicks</th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">Signups</th>
                  <th scope="col" className="py-1.5 text-right font-normal">Click rate</th>
                </tr>
              </thead>
              <tbody>
                {published.map((i) => (
                  <tr key={i.draft.id} className="border-b last:border-b-0">
                    <td className="py-2 pr-3">
                      {i.draft.publishedUrl ? (
                        <a href={i.draft.publishedUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:no-underline">
                          {entry(i)}
                        </a>
                      ) : (
                        entry(i)
                      )}
                    </td>
                    <td className="num py-2 pr-3 text-muted-foreground">{i.draft.publishedAt}</td>
                    <td className="num py-2 pr-3 text-right">{i.draft.views ?? "–"}</td>
                    <td className="num py-2 pr-3 text-right">{i.draft.clicks ?? "–"}</td>
                    <td className="num py-2 pr-3 text-right">{i.draft.signups ?? "–"}</td>
                    <td className="num py-2 text-right">{rate(i) === null ? "–" : `${(rate(i)! * 100).toFixed(1)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-muted-foreground">Nothing published yet. Mark a post as published, then enter its views, clicks and signups: the next run learns from them.</p>
        )}
      </div>
    </div>
  );
}
