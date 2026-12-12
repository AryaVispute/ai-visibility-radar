/** Zod schemas for every write. Server actions parse input with these. */
import { z } from "zod";
import { BRANDS, PROMPT_CATEGORIES } from "./types";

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

/* Reviews */

/** A verdict on an extracted mention, or a tracked brand the extraction missed. */
export const reviewInputSchema = z.discriminatedUnion("verdict", [
  z.object({
    verdict: z.enum(["correct", "wrong", "wrong_type"]),
    responseId: z.string().trim().min(1).max(64),
    mentionId: z.string().trim().min(1).max(64),
  }),
  z.object({
    verdict: z.literal("missed"),
    responseId: z.string().trim().min(1).max(64),
    brand: z.enum(BRANDS, { message: "Choose a tracked brand." }),
  }),
]);
export type ReviewInput = z.infer<typeof reviewInputSchema>;

/* Runs */

export const ANSWER_MIN = 20;
export const ANSWER_MAX = 20_000;
export const MAX_CITED_URLS = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A required id picked from a list: empty gets the friendly message, junk gets "Unknown". */
const pickedId = (missing: string, what: string) => z.string().trim().min(1, missing).regex(UUID, `Unknown ${what}.`);

/** Cited URLs arrive as text, one per line (or separated by spaces/commas). */
const citedUrlsText = z
  .string()
  .max(10_000)
  .transform((value) => value.split(/[\s,]+/).map((u) => u.trim()).filter(Boolean))
  .pipe(
    z
      .array(z.url({ protocol: /^https?$/, message: "Cited URLs must be full links starting with http:// or https://." }))
      .max(MAX_CITED_URLS, `Paste at most ${MAX_CITED_URLS} links.`),
  )
  .transform((urls) => [...new Set(urls)]);

export const manualResponseSchema = z.object({
  runId: pickedId("Unknown run.", "run"),
  modelId: pickedId("Choose which free web app answered.", "model"),
  promptId: pickedId("Choose the prompt you asked.", "prompt"),
  rawText: z
    .string()
    .trim()
    .min(ANSWER_MIN, `Paste the full answer, at least ${ANSWER_MIN} characters.`)
    .max(ANSWER_MAX, `Answers are capped at ${ANSWER_MAX.toLocaleString("en-US")} characters.`),
  citedUrls: citedUrlsText,
});

export const startRunSchema = z.object({ dryRun: z.boolean().default(false) });
export const processRunSchema = z.object({ resumeSkipped: z.boolean().default(false) });
