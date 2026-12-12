@AGENTS.md

# AI Visibility Radar

## Goal
Measure how often AI models (Claude, GPT, Gemini, Llama, DeepSeek, Qwen, Perplexity)
recommend **AeroLeads** (B2B email/phone finder) versus competitors (Apollo, Hunter,
Lusha, Snov.io, RocketReach, Kaspr, ZoomInfo) when asked real buyer questions. Find
where AeroLeads is missing from AI answers and what to do about it.

Current state: frontend complete; Supabase connected for storage. `DATA_SOURCE`
picks `mock` (seeded demo data, default) or `supabase`. A free-only runner
(`lib/runner.ts`) collects answers from free API models; ChatGPT, Claude and
DeepSeek answers are pasted manually. Brand-mention analysis comes next.

## Cost rule: this project never uses paid models
- Total cost must stay $0. Only free models: OpenRouter ids ending in `:free`,
  Gemini on the AI Studio free tier (no billing), Groq on the free plan.
- The runner refuses any model with `is_free = false`, and stops a run with
  "Paid usage detected" if an OpenRouter response reports a cost above zero.
- No web search (it costs money), no paid fallbacks, no "just this once".
- Before adding a model, confirm it is free and set `daily_limit` under the
  provider's free limit with a safety margin.

## Stack
- Next.js 16 (App Router, Cache Components on, no `src/` dir) + TypeScript
- Tailwind CSS v4 + shadcn/ui (radix base, `components/ui`)
- Recharts (charts), lucide-react (icons), next-themes (light/dark)
- Supabase (`@supabase/supabase-js`; `@supabase/ssr` installed for future auth), Zod, server-only
- Aceternal components (copied source in `components/`): chapter-rail,
  fit-title, pinned-steps, running-head, notification-stack

Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before
using an unfamiliar API. Pages that read `searchParams`/`params` must sit inside a
Suspense boundary (`loading.tsx` or `<Suspense>`). Don't call `Date.now()` /
`Math.random()` in server components.

## Folder conventions
```
app/                     routes only; thin pages that call lib/data.ts
  page.tsx               landing (ChapterRail, FitTitle, PinnedSteps)
  report/                public read-only report (ChapterRail, RunningHead <1024px)
  dashboard/             sidebar layout: overview, prompts, runs, runs/[id], insights
components/
  ui/                    shadcn primitives (generated; edit sparingly)
  *.tsx (root)           Aceternal components (notification-stack patched to monochrome)
  charts/                Recharts wrappers + heatmap table
  dashboard/             dashboard-only components
  marketing/             landing/report-only components
  shared/                cross-cutting: demo badge, empty state, theme toggle, etc.
lib/
  types.ts               domain types (camelCase); keep in sync with the SQL schema
  models.ts              the models every run queries (seed + mock read this)
  mock-data.ts           seeded mock dataset (no computed numbers)
  metrics.ts             pure functions computing every metric from raw mentions
  data.ts                the ONLY data access layer pages use; switches on DATA_SOURCE
  data/types.ts          return types + DataSource interface
  data/views.ts          shared view builders (both sources use these)
  data/mock.ts           mock source (in-memory prompt edits)
  data/supabase.ts       Supabase source ("use cache", tag radar-data)
  supabase/server.ts     service-role client, server-only (writes)
  supabase/public.ts     anon client (reads, RLS read-only)
  supabase/mappers.ts    the one place rows (snake_case) <-> domain (camelCase)
  providers/             server-only fetch clients: openrouter, gemini, groq; ask() in index.ts
  runner.ts              createRun / processRun (resumable) / resumeSkipped
  prompt-selection.ts    the 20 prompts active by default
  admin.ts               signed httpOnly admin cookie
  validation.ts          Zod schemas for every write
  sources.ts             classifies cited URLs (listicle, review site, ...)
supabase/migrations/     SQL, run manually in the Supabase SQL Editor
scripts/seed.ts          npm run db:seed (idempotent; sets "active" only on first insert)
scripts/run.ts           npm run radar:run (CLI runner)
app/api/runs/            POST /api/runs, POST /api/runs/[id]/process (admin only)
```
- Pages read data only through async functions in `lib/data.ts`.
- Never hardcode computed numbers; compute them in `lib/metrics.ts`.
- Dashboard filters (`run`, `model`) live in URL search params.
- Run-dependent reads return `null` when no runs exist; pages show `<NoRunsYet />`.
- Writes: server actions only, guarded by `isAdmin()`, validated with Zod, then
  `updateTag(DATA_TAG)`. Database writes use the service role client; RLS has no
  write policies.

## Models (free only)
Checked on **2026-12-12** against the OpenRouter, Gemini and Groq model lists and
free-tier limits. Source of truth: `lib/models.ts` (seeded by `npm run db:seed`).

| Model | Provider | API id | Daily limit | Pace | Output cap |
|---|---|---|---|---|---|
| Nemotron 3 Ultra (NVIDIA) | openrouter | `nvidia/nemotron-3-ultra-550b-a55b:free` | 20 | 15/min | 1,500 |
| Muse Ember 1.1 (Meta) | openrouter | `meta/muse-ember-1.1:free` | 20 | 15/min | **2,500, reasoning effort low** |
| Gemini 3.5 Flash Lite | google | `gemini-3.5-flash-lite` | 40 | 10/min | 1,500 |
| Qwen3.8 27B | groq | `qwen/qwen3.8-27b` | 200 | 4/min | 1,500 |
| ChatGPT / Claude / DeepSeek (free web apps) | manual | `manual/*` | never called | | |

Output cap: 1,500 tokens for every model (raised from 1,000 on 2026-12-12 so fewer
answers stop before listing every tool). Answers that stop at the cap are stored
with `truncated = true` and badged "Truncated" on the run page.

**Exception, Muse Ember only:** it always reasons and OpenRouter can't turn that
off. At 1,000 tokens it spent the whole budget thinking and returned nothing; at
low effort it still used ~650 tokens thinking. It gets 2,500 tokens with
`reasoning_effort = low`, leaving roughly the same room for the answer as the
others. Set per model in `lib/models.ts` (`maxOutputTokens`, `reasoningEffort`).

Free limits behind those numbers:
- OpenRouter: 20 req/min, 50 req/day per account shared by all `:free` models (<$10 credits).
- Gemini 3.5 Flash Lite: 15 req/min, 250K tokens/min; daily cap not shown in AI Studio.
- Groq free: 1,000 req/day, 8,000 tokens/min (the binding limit: ~5 answers of 1,500 tokens a minute, so we pace at 4).
- OpenRouter budget for one full run: 2 models x 20 prompts = 40 requests, plus 5 kept in reserve.

Substitutions: no free DeepSeek or Qwen on OpenRouter and no Llama chat model on
Groq, so Qwen runs on Groq, Meta's Muse Ember replaces Llama, Nemotron was
added, and DeepSeek is sampled manually. The old paid lineup stays in the
database as inactive, not-free rows and as the mock demo's models.

## Design system — strict black and white
- Monochrome only: black, white, neutral grays. No brand colors, no gradients.
  Hierarchy comes from typography, weight, spacing and 1px borders.
- Light: `#FFFFFF` bg / `#000000` text. Dark: true black `#000000` bg / `#FFFFFF` text.
  Muted text `#525252` / `#A3A3A3`; borders `#E5E5E5` / `#262626`; hover fill `#F5F5F5` / `#111111`.
- Type: **Schibsted Grotesk** (UI, `font-sans`), **IBM Plex Mono** (all numbers and
  data labels, `font-mono` + `tabular-nums`). Sentence case, no all-caps eyebrows,
  no `→` appended to links. Big confident numbers on stat cards.
- Signature motif: the AI answer itself — model responses with brand names
  underlined (AeroLeads underlined + bold). Never use color to mark mentions.
- Charts: AeroLeads solid black (white in dark), competitors in grays; label bars
  directly, never rely on shade alone. Heatmap: grayscale intensity with values printed.
- No shadows, no decorative motion. Respect `prefers-reduced-motion`. Visible focus rings.
- `<DemoBadge />` wherever data appears; it renders only when DATA_SOURCE=mock.
- ChapterRail only on `/` and `/report` (`.chapter-page` adds right padding + hides scrollbar).

## Rules
1. After every task, append the user's prompt verbatim plus a short summary of
   what was done to `PROMPTS.md` (numbered, newest at bottom).
2. Never hardcode API keys; use `.env.local` and document variables in `.env.example`.
3. Small, typed, reusable components and functions. Ask before adding dependencies
   beyond the stack above.
4. Use the frontend-design skill for any UI work.

## Commands
- `npm run dev` — dev server on http://localhost:3000
- `npm run build` / `npm run lint`
- `npm run db:seed` — seed prompts and models into Supabase (reads .env.local)
- `npm run radar:run -- --dry-run` — 2 prompts x 2 models; `npm run radar:run` full run;
  `npm run radar:run -- --resume <runId>` retries skipped tasks
- `/admin` — sign in with ADMIN_SECRET to edit prompts

Never print values from `.env.local`; refer to variables by name only.
