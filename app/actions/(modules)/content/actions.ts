"use server";

import { updateTag } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { DATA_TAG } from "@/lib/data";
import { ContentTablesMissingError, DraftChangeError, editDraft, markPublished, saveResults, schedule, setReview } from "@/lib/actions/content/store";
import { editInputSchema, publishInputSchema, resultsInputSchema, reviewInputSchema, scheduleInputSchema } from "@/lib/actions/content/validation";
import type { ActionResult } from "@/app/dashboard/prompts/actions";
import { firstIssue } from "@/lib/validation";
import type { z } from "zod";

const NOT_ADMIN = "View only. Sign in as admin to manage content drafts.";

/** Admin check → Zod → the change → refresh the cached pages. Expected problems come back as plain messages. */
async function guarded<S extends z.ZodType, T>(schema: S, input: unknown, work: (data: z.infer<S>) => Promise<T>): Promise<ActionResult<T>> {
  if (!(await isAdmin())) return { ok: false, error: NOT_ADMIN };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    const data = await work(parsed.data);
    updateTag(DATA_TAG);
    return { ok: true, data };
  } catch (err) {
    if (err instanceof DraftChangeError || err instanceof ContentTablesMissingError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Couldn't save the change. Check the server log." };
  }
}

export async function reviewDraftAction(input: unknown) {
  return guarded(reviewInputSchema, input, (d) => setReview(d.id, d.review));
}

export async function editDraftAction(input: unknown) {
  return guarded(editInputSchema, input, (d) => editDraft(d.id, d.fields, d.factIds));
}

export async function scheduleDraftAction(input: unknown) {
  return guarded(scheduleInputSchema, input, (d) => schedule(d.id, d.date));
}

export async function publishDraftAction(input: unknown) {
  return guarded(publishInputSchema, input, (d) => markPublished(d.id, d.url, d.date));
}

export async function saveResultsAction(input: unknown) {
  return guarded(resultsInputSchema, input, (d) => saveResults(d.id, d));
}
