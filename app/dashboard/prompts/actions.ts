"use server";

import { updateTag } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { DATA_TAG, DuplicatePromptError, createPrompt, deletePrompt, setPromptActive, updatePrompt } from "@/lib/data";
import type { Prompt } from "@/lib/types";
import { firstIssue, promptIdSchema, promptInputSchema } from "@/lib/validation";
import { z } from "zod";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const NOT_ADMIN = "View only. Sign in as admin to change prompts.";

async function guarded<T>(work: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  if (!(await isAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    const result = await work();
    if (result.ok) updateTag(DATA_TAG);
    return result;
  } catch (err) {
    if (err instanceof DuplicatePromptError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Couldn't save the change. Check the server log and try again." };
  }
}

export async function createPromptAction(input: unknown): Promise<ActionResult<Prompt>> {
  return guarded(async () => {
    const parsed = promptInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    return { ok: true, data: await createPrompt(parsed.data) };
  });
}

export async function updatePromptAction(id: unknown, input: unknown): Promise<ActionResult<Prompt>> {
  return guarded(async () => {
    const pid = promptIdSchema.safeParse(id);
    const parsed = promptInputSchema.safeParse(input);
    if (!pid.success) return { ok: false, error: "Unknown prompt." };
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    const prompt = await updatePrompt(pid.data, parsed.data);
    return prompt ? { ok: true, data: prompt } : { ok: false, error: "This prompt no longer exists." };
  });
}

export async function setPromptActiveAction(id: unknown, active: unknown): Promise<ActionResult<Prompt>> {
  return guarded(async () => {
    const pid = promptIdSchema.safeParse(id);
    const flag = z.boolean().safeParse(active);
    if (!pid.success || !flag.success) return { ok: false, error: "Unknown prompt." };
    const prompt = await setPromptActive(pid.data, flag.data);
    return prompt ? { ok: true, data: prompt } : { ok: false, error: "This prompt no longer exists." };
  });
}

export async function deletePromptAction(id: unknown): Promise<ActionResult> {
  return guarded(async () => {
    const pid = promptIdSchema.safeParse(id);
    if (!pid.success) return { ok: false, error: "Unknown prompt." };
    return (await deletePrompt(pid.data)) ? { ok: true, data: undefined } : { ok: false, error: "This prompt no longer exists." };
  });
}
