"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { deleteReviewAction, saveReviewAction } from "@/app/dashboard/review/actions";
import { useNotify } from "@/components/dashboard/notices-provider";
import { HighlightedResponse } from "@/components/shared/highlighted-response";
import { ManualTag } from "@/components/shared/manual-tag";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ReviewItem } from "@/lib/data";
import { modelName } from "@/lib/format";
import { BRANDS, OWN_BRAND, type Brand, type Mention, type ReviewVerdict } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_LABEL = { recommended: "recommended", mentioned: "named only", warned_against: "warned against" } as const;
const CHOICES: { verdict: Exclude<ReviewVerdict, "missed">; label: string; hint: string }[] = [
  { verdict: "correct", label: "Correct", hint: "Real mention, right type" },
  { verdict: "wrong_type", label: "Wrong type", hint: "Real mention, wrong type" },
  { verdict: "wrong", label: "Not a mention", hint: "The brand isn't really mentioned" },
];

type Verdicts = Record<string, ReviewVerdict | undefined>;

function MentionRow({ mention, verdict, disabled, onPick }: { mention: Mention; verdict?: ReviewVerdict; disabled: boolean; onPick: (v: Exclude<ReviewVerdict, "missed">) => void }) {
  const name = `verdict-${mention.id}`;
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className={cn(mention.brand === OWN_BRAND && "font-bold")}>
          <span className="num mr-2 text-muted-foreground">{mention.position}</span>
          {mention.brand}
          <span className="ml-2 text-xs text-muted-foreground">
            {TYPE_LABEL[mention.mentionType]}
            {mention.verified ? "" : " (default, unverified)"}
          </span>
        </p>
      </div>
      {mention.evidence ? <p className="text-xs leading-relaxed text-muted-foreground">&ldquo;{mention.evidence}&rdquo;</p> : null}
      <fieldset className="flex flex-wrap gap-1.5" disabled={disabled}>
        <legend className="sr-only">Verdict for {mention.brand}</legend>
        {CHOICES.map((c) => (
          <label
            key={c.verdict}
            title={c.hint}
            className={cn(
              "cursor-pointer rounded-sm border px-2 py-1 text-xs transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60",
              verdict === c.verdict ? "border-foreground bg-foreground text-background" : "hover:bg-hover",
            )}
          >
            <input type="radio" name={name} value={c.verdict} checked={verdict === c.verdict} onChange={() => onPick(c.verdict)} className="sr-only" />
            {c.label}
          </label>
        ))}
      </fieldset>
    </li>
  );
}

/** One sampled answer: the text, its extracted brands with verdict controls, and missed brands. */
export function ReviewCard({ item, index, total, readOnly }: { item: ReviewItem; index: number; total: number; readOnly: boolean }) {
  const notify = useNotify();
  const [pending, startTransition] = useTransition();
  const { response, prompt, model, reviews } = item;
  const saved: Verdicts = Object.fromEntries(reviews.filter((r) => r.mentionId).map((r) => [r.mentionId!, r.verdict]));
  const [verdicts, setOptimistic] = useOptimistic(saved, (state: Verdicts, next: { mentionId: string; verdict: ReviewVerdict }) => ({ ...state, [next.mentionId]: next.verdict }));
  const missed = reviews.filter((r) => r.verdict === "missed");
  const extracted = new Set(response.mentions.map((m) => m.brand));
  const missable = BRANDS.filter((b) => !extracted.has(b) && !missed.some((r) => r.brand === b));
  const [missedPick, setMissedPick] = useState<Brand | "">("");
  const disabled = readOnly || pending;

  function pick(mention: Mention, verdict: Exclude<ReviewVerdict, "missed">) {
    startTransition(async () => {
      setOptimistic({ mentionId: mention.id, verdict });
      const res = await saveReviewAction({ verdict, responseId: response.id, mentionId: mention.id });
      if (!res.ok) notify({ kind: "error", title: "Verdict not saved", message: res.error });
    });
  }

  function addMissed() {
    if (!missedPick) return;
    const brand = missedPick;
    startTransition(async () => {
      const res = await saveReviewAction({ verdict: "missed", responseId: response.id, brand });
      if (res.ok) setMissedPick("");
      else notify({ kind: "error", title: "Missed brand not saved", message: res.error });
    });
  }

  function removeMissed(id: string) {
    startTransition(async () => {
      const res = await deleteReviewAction(id);
      if (!res.ok) notify({ kind: "error", title: "Couldn't remove it", message: res.error });
    });
  }

  const reviewedAll = response.mentions.every((m) => verdicts[m.id]);
  const headingId = `review-${response.id}`;
  return (
    <article aria-labelledby={headingId} className={cn("rounded-lg border", reviewedAll && (response.mentions.length > 0 || missed.length > 0) ? "border-foreground" : undefined)}>
      <header className="space-y-1 border-b px-5 py-3">
        <p className="num text-xs text-muted-foreground">
          Answer {index} of {total}
        </p>
        <h2 id={headingId} className="font-semibold">
          {prompt?.text ?? "Prompt removed from the bank"}
        </h2>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {model ? modelName(model) : "Unknown model"}
          {response.source === "manual" ? <ManualTag /> : null}
          {response.truncated ? <span className="rounded-sm border border-foreground px-1.5 text-xs text-foreground">Truncated</span> : null}
        </p>
      </header>
      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="max-h-[28rem] overflow-y-auto rounded-sm pr-2" tabIndex={0} aria-label="Answer text">
          <HighlightedResponse text={response.rawText} className="max-w-[70ch]" />
        </div>
        <div className="space-y-5 text-sm">
          <section>
            <h3 className="text-xs text-muted-foreground">Extracted brands</h3>
            {response.mentions.length === 0 ? (
              <p className="py-3 text-muted-foreground">No tracked brands were extracted. Add any the answer names below.</p>
            ) : (
              <ul className="divide-y">
                {response.mentions.map((m) => (
                  <MentionRow key={m.id} mention={m} verdict={verdicts[m.id]} disabled={disabled} onPick={(v) => pick(m, v)} />
                ))}
              </ul>
            )}
          </section>
          <section className="space-y-2">
            <h3 className="text-xs text-muted-foreground">Missed brands</h3>
            {missed.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {missed.map((r) => (
                  <li key={r.id} className="inline-flex items-center gap-1 rounded-sm border border-dashed border-foreground py-0.5 pl-2 pr-0.5 text-xs">
                    {r.brand}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeMissed(r.id)}
                      className="rounded-sm p-0.5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                      aria-label={`Remove ${r.brand} from missed brands`}
                    >
                      <X aria-hidden className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {missable.length > 0 ? (
              <div className="flex gap-2">
                <Select value={missedPick} onValueChange={(v) => setMissedPick(v as Brand)} disabled={disabled}>
                  <SelectTrigger className="h-8 flex-1" aria-label="Tracked brand the extraction missed">
                    <SelectValue placeholder="Brand it missed" />
                  </SelectTrigger>
                  <SelectContent>
                    {missable.map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" size="sm" variant="outline" disabled={disabled || !missedPick} onClick={addMissed}>
                  <Plus aria-hidden /> Add missed
                </Button>
              </div>
            ) : (
              <p className="text-muted-foreground">Every tracked brand is accounted for.</p>
            )}
          </section>
        </div>
      </div>
    </article>
  );
}
