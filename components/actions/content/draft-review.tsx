"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { editDraftAction, publishDraftAction, reviewDraftAction, saveResultsAction, scheduleDraftAction } from "@/app/actions/(modules)/content/actions";
import { useNotify } from "@/components/dashboard/notices-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FORMAT_SPEC } from "@/lib/actions/content/drafts";
import type { ContentDraft } from "@/lib/actions/content/types";
import type { AeroFact } from "@/lib/actions/mention-gaps/types";

type Result = { ok: true } | { ok: false; error: string };

const REVIEW_LABEL: Record<ContentDraft["review"], string> = {
  pending: "Waiting for review",
  approved: "Approved",
  rejected: "Rejected",
  published: "Published",
};

const isStored = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Admin only. One draft: read it, approve, edit (re-checked), reject, schedule, mark published, enter results. */
export function DraftReview({ draft, facts }: { draft: ContentDraft; facts: AeroFact[] }) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const router = useRouter();
  const notify = useNotify();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"view" | "edit" | "publish">("view");
  const spec = FORMAT_SPEC[draft.format];
  const stored = isStored(draft.id);
  const factById = new Map(facts.map((f) => [f.id, f]));
  const uid = useId();

  const act = (done: string, run: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      const r = await run();
      if (!r.ok) {
        notify({ kind: "error", title: "Not saved", message: r.error });
        return;
      }
      notify({ title: done, message: `${spec.name}: ${done.toLowerCase()}.` });
      after?.();
      router.refresh();
    });

  const header = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h4 className="font-medium">{spec.name}</h4>
      <p className="text-xs text-muted-foreground">
        {draft.status === "ok" ? (
          <>
            Quality <span className="num text-foreground">{draft.quality}</span>
            {draft.qualityParts ? (
              <>
                {" "}
                (hook <span className="num">{draft.qualityParts.hook}</span>, specific <span className="num">{draft.qualityParts.specificity}</span>, facts{" "}
                <span className="num">{draft.qualityParts.facts}</span>, call to action <span className="num">{draft.qualityParts.cta}</span>)
              </>
            ) : null}
            {draft.model ? `, ${draft.edited ? "edited by an admin" : `by ${draft.model}`}` : null}. {REVIEW_LABEL[draft.review]}
            {draft.scheduledFor && draft.review === "approved" ? `, planned for ${draft.scheduledFor}` : ""}.
          </>
        ) : draft.status === "rejected" ? (
          "Rejected by the checks"
        ) : draft.status === "skipped" ? (
          "Not drafted yet"
        ) : (
          "Waiting to be drafted"
        )}
      </p>
    </div>
  );

  if (draft.status !== "ok") {
    return (
      <article className="min-w-0 space-y-2 rounded-md border border-dashed p-4">
        {header}
        <p className="text-sm text-muted-foreground">{draft.note ?? "No draft yet. Run again, or use --redraft after the free limits reset."}</p>
      </article>
    );
  }

  return (
    <article className={`min-w-0 space-y-4 rounded-md border p-4 ${draft.review === "rejected" ? "opacity-60" : ""}`} aria-labelledby={`${uid}-h`}>
      <div id={`${uid}-h`}>{header}</div>

      {mode === "edit" ? (
        <EditForm draft={draft} disabled={pending} onCancel={() => setMode("view")} onSave={(fields, factIds) => act("Saved", () => editDraftAction({ id: draft.id, fields, factIds }), () => setMode("view"))} />
      ) : (
        <dl className="space-y-3">
          {spec.fields.map((f) => (
            <div key={f.key}>
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 max-w-[75ch] whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{draft.fields[f.key]}</dd>
            </div>
          ))}
        </dl>
      )}

      {draft.factIds.length ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Facts used ({draft.factIds.join(", ")})</summary>
          <ul className="mt-1 space-y-0.5">
            {draft.factIds.map((id) => (
              <li key={id}>
                <span className="num">{id}</span> {factById.get(id)?.text}{" "}
                {factById.get(id) ? (
                  <a href={factById.get(id)!.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    source
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {!stored ? (
        <p className="text-xs text-muted-foreground">Read-only: this run is in the local file. Run migration 0009, then npm run actions:content -- --upload, to review it here.</p>
      ) : mode === "view" ? (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {draft.review === "pending" ? (
            <>
              <Button size="sm" disabled={pending} onClick={() => act("Approved", () => reviewDraftAction({ id: draft.id, review: "approved" }))}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setMode("edit")}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act("Rejected", () => reviewDraftAction({ id: draft.id, review: "rejected" }))}>
                Reject
              </Button>
            </>
          ) : null}
          {draft.review === "rejected" ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => act("Moved back to review", () => reviewDraftAction({ id: draft.id, review: "pending" }))}>
              Move back to review
            </Button>
          ) : null}
          {draft.review === "approved" ? (
            <>
              <ScheduleForm draft={draft} today={today} disabled={pending} onSave={(date) => act(date ? "Scheduled" : "Removed from the calendar", () => scheduleDraftAction({ id: draft.id, date }))} />
              <Button size="sm" disabled={pending} onClick={() => setMode("publish")}>
                Mark as published
              </Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => act("Moved back to review", () => reviewDraftAction({ id: draft.id, review: "pending" }))}>
                Undo approval
              </Button>
            </>
          ) : null}
          {draft.review === "published" ? <ResultsForm draft={draft} disabled={pending} onSave={(r) => act("Results saved", () => saveResultsAction({ id: draft.id, ...r }))} /> : null}
        </div>
      ) : mode === "publish" ? (
        <PublishForm today={today} disabled={pending} onCancel={() => setMode("view")} onSave={(url, date) => act("Marked as published", () => publishDraftAction({ id: draft.id, url, date }), () => setMode("view"))} />
      ) : null}
    </article>
  );
}

function EditForm({ draft, disabled, onSave, onCancel }: { draft: ContentDraft; disabled: boolean; onSave: (fields: Record<string, string>, factIds: string[]) => void; onCancel: () => void }) {
  const spec = FORMAT_SPEC[draft.format];
  const [fields, setFields] = useState(draft.fields);
  const [facts, setFacts] = useState(draft.factIds.join(", "));
  const uid = useId();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(fields, facts.split(/[\s,]+/).filter(Boolean).map((f) => f.toUpperCase()));
      }}
    >
      {spec.fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <Label htmlFor={`${uid}-${f.key}`}>{f.label}</Label>
          {f.multiline || f.max > 120 ? (
            <Textarea id={`${uid}-${f.key}`} value={fields[f.key] ?? ""} rows={f.max > 600 ? 8 : 3} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
          ) : (
            <Input id={`${uid}-${f.key}`} value={fields[f.key] ?? ""} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
          )}
        </div>
      ))}
      <div className="space-y-1">
        <Label htmlFor={`${uid}-facts`}>Facts used (ids, comma separated)</Label>
        <Input id={`${uid}-facts`} value={facts} onChange={(e) => setFacts(e.target.value)} className="max-w-xs font-mono" />
      </div>
      <p className="text-xs text-muted-foreground">Saving runs the same checks as the model’s drafts: facts by id, the tracking link once, no unsupported claims or stray numbers.</p>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={disabled}>
          Save changes
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ScheduleForm({ draft, today, disabled, onSave }: { draft: ContentDraft; today: string; disabled: boolean; onSave: (date: string | null) => void }) {
  const [date, setDate] = useState(draft.scheduledFor ?? "");
  const uid = useId();
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(date || null);
      }}
    >
      <Label htmlFor={`${uid}-date`} className="sr-only">
        Publish date
      </Label>
      <Input id={`${uid}-date`} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="h-8 w-40" />
      <Button size="sm" type="submit" variant="outline" disabled={disabled || date === (draft.scheduledFor ?? "")}>
        {date ? "Schedule" : "Unschedule"}
      </Button>
    </form>
  );
}

function PublishForm({ today, disabled, onSave, onCancel }: { today: string; disabled: boolean; onSave: (url: string, date: string) => void; onCancel: () => void }) {
  const [url, setUrl] = useState("");
  const [date, setDate] = useState(today);
  const uid = useId();
  return (
    <form
      className="flex flex-wrap items-end gap-3 border-t pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(url.trim(), date);
      }}
    >
      <div className="min-w-64 flex-1 space-y-1">
        <Label htmlFor={`${uid}-url`}>Link to the published post</Label>
        <Input id={`${uid}-url`} type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${uid}-pd`}>Published on</Label>
        <Input id={`${uid}-pd`} type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
      </div>
      <Button size="sm" type="submit" disabled={disabled}>
        Mark as published
      </Button>
      <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}

function ResultsForm({ draft, disabled, onSave }: { draft: ContentDraft; disabled: boolean; onSave: (r: { views: number; clicks: number; signups: number }) => void }) {
  const [r, setR] = useState({ views: String(draft.views ?? ""), clicks: String(draft.clicks ?? ""), signups: String(draft.signups ?? "") });
  const uid = useId();
  const fields = [
    { key: "views", label: "Views" },
    { key: "clicks", label: "Clicks (UTM)" },
    { key: "signups", label: "Signups (UTM)" },
  ] as const;
  return (
    <form
      className="flex w-full flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ views: Number(r.views || 0), clicks: Number(r.clicks || 0), signups: Number(r.signups || 0) });
      }}
    >
      {draft.publishedUrl ? (
        <p className="w-full text-xs text-muted-foreground">
          Published {draft.publishedAt}:{" "}
          <a href={draft.publishedUrl} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">
            {draft.publishedUrl}
          </a>
        </p>
      ) : null}
      {fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <Label htmlFor={`${uid}-${f.key}`}>{f.label}</Label>
          <Input id={`${uid}-${f.key}`} inputMode="numeric" pattern="[0-9]*" value={r[f.key]} onChange={(e) => setR({ ...r, [f.key]: e.target.value })} className="num w-28" />
        </div>
      ))}
      <Button size="sm" type="submit" disabled={disabled}>
        Save results
      </Button>
    </form>
  );
}
