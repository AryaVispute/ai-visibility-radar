/** Zod schemas for every write. Server actions parse input with these. */
import { z } from "zod";
import { PROMPT_CATEGORIES } from "./types";

export const PROMPT_MIN = 12;
export const PROMPT_MAX = 500;

export const promptInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(PROMPT_MIN, `Write the question as a buyer would ask it, at least ${PROMPT_MIN} characters.`)
    .max(PROMPT_MAX, `Keep prompts under ${PROMPT_MAX} characters.`),
  category: z.enum(PROMPT_CATEGORIES, { message: "Choose a category." }),
  active: z.boolean(),
});

export const promptIdSchema = z.string().trim().min(1).max(64);

export const adminLoginSchema = z.object({
  password: z.string().min(1, "Enter the admin password.").max(512),
});

/** First validation message, for showing next to a form. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
