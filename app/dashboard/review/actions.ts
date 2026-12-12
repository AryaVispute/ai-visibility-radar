"use server";

import { updateTag } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { DATA_TAG, deleteReview, saveReview } from "@/lib/data";
import { firstIssue, promptIdSchema, reviewInputSchema } from "@/lib/validation";
import type { ActionResult } from "@/app/dashboard/prompts/actions";

const NOT_ADMIN = "View only. Sign in as admin to review answers.";

function message(err: unknown) {
  console.error(err);
  return err instanceof Error && err.message.length < 160 ? err.message : "Couldn't save the review. Check the server log.";
}

/** Marks an extracted mention correct / wrong type / not a mention, or adds a missed brand. */
export async function saveReviewAction(input: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return { ok: false, error: NOT_ADMIN };
  const parsed = reviewInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    await saveReview(parsed.data);
    updateTag(DATA_TAG);
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}

export async function deleteReviewAction(id: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return { ok: false, error: NOT_ADMIN };
  const parsed = promptIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "Unknown review." };
  try {
    await deleteReview(parsed.data);
    updateTag(DATA_TAG);
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: message(err) };
  }
}
