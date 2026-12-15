/** Zod schemas for every Content Engine admin write. */
import { z } from "zod";

const id = z.uuid({ error: "Unknown draft. Upload the run to Supabase first (migration 0009), then reload." });
const isoDate = z.iso.date({ error: "Use a date like 2026-12-20." });

export const reviewInputSchema = z.object({ id, review: z.enum(["pending", "approved", "rejected"]) });
export const editInputSchema = z.object({
  id,
  fields: z.record(z.string().regex(/^[a-z]+$/), z.string().max(3000)).refine((f) => Object.keys(f).length >= 1 && Object.keys(f).length <= 6, "Unexpected fields."),
  factIds: z.array(z.string().regex(/^F\d{1,3}$/, "Fact ids look like F12.")).max(12),
});
export const scheduleInputSchema = z.object({ id, date: isoDate.nullable() });
export const publishInputSchema = z.object({
  id,
  url: z.url({ protocol: /^https?$/, error: "Paste the full link to the published post (https://…)." }).max(500),
  date: isoDate,
});
const count = z.coerce.number({ error: "Use whole numbers." }).int("Use whole numbers.").min(0, "Numbers can't be negative.").max(100_000_000);
export const resultsInputSchema = z.object({ id, views: count, clicks: count, signups: count });
