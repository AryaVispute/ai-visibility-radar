"use server";

import { updateTag } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { DATA_TAG, DuplicateManualResponseError, addManualResponse } from "@/lib/data";
import { firstIssue, manualResponseSchema } from "@/lib/validation";
import type { ActionResult } from "@/app/dashboard/prompts/actions";

/** Saves an answer pasted from a free web app (ChatGPT, Claude, DeepSeek) with source "manual". */
export async function addManualResponseAction(input: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return { ok: false, error: "View only. Sign in as admin to add answers." };
  const parsed = manualResponseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  try {
    await addManualResponse(parsed.data);
    updateTag(DATA_TAG);
    return { ok: true, data: undefined };
  } catch (err) {
    if (err instanceof DuplicateManualResponseError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: err instanceof Error && err.message.length < 140 ? err.message : "Couldn't save the answer. Check the server log." };
  }
}
