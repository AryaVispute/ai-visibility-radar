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
DeepSeek answers are pasted manually. Analysis (`lib/analysis/`) finds brands by
rule, classifies them with a free model and verifies the result; insights
(`lib/insights.ts`) and a hand-check page (`/dashboard/review`) build on it.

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
  runner.ts              createRun / processRun (resumable) / resumeSkipped / requeueTasks
  usage.ts               daily request counts (responses + model_calls), logModelCall
  brands.ts              tracked brands, aliases, own domains
  analysis/              rule-extract, llm-classify, verify, schema, analyze (resumable)
  insights-rules.ts      deterministic insight cards (pure); insights.ts adds free-model ideas
  review.ts              fixed 15-answer sample + precision/recall (pure)
  prompt-selection.ts    the 20 prompts active by default
  admin.ts               signed httpOnly admin cookie
  validation.ts          Zod schemas for every write
  sources.ts             classifies cited URLs (listicle, review site, ...)
supabase/migrations/     SQL, run manually in the Supabase SQL Editor
scripts/seed.ts          npm run db:seed (idempotent; sets "active" only on first insert)
scripts/run.ts           npm run radar:run (CLI runner)
scripts/analyze.ts       npm run radar:analyze (analysis + insights)
tests/                   npm test (node:test via tsx, 6 fixture answers)
content/findings.md      written findings with {{placeholders}} (npm run findings:check)
lib/findings/            placeholder registry + checker; source.ts fills them from live data
.github/workflows/       weekly-radar.yml: weekly + manual run of scripts/weekly.ts
app/api/runs/            POST /api/runs, POST /api/runs/[id]/process, POST /api/runs/[id]/analyze (admin only)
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
| Nemotron 3 Ultra (NVIDIA) | openrouter | `nvidia/nemotron-3-ultra-550b-a55b:free` | 22 | 15/min | **2,500** |
| Muse Ember 1.1 (Meta) | openrouter | `meta/muse-ember-1.1:free` | 22 | 15/min | **3,500, reasoning effort low** |
| Gemini 3.5 Flash Lite | google | `gemini-3.5-flash-lite` | 40 | 10/min | 2,000 |
| Qwen3.8 27B | groq | `qwen/qwen3.8-27b` | 400 | 1/min | **950, reasoning off, 2 continuations** |
| ChatGPT / Claude / DeepSeek (free web apps) | manual | `manual/*` | never called | | |

Goal: truncation as close to zero as possible. Default output cap 2,000 tokens
(`DEFAULT_MAX_OUTPUT_TOKENS`). The pilot run (before these fixes) had Nemotron 19/20
and Qwen 13/20 answers cut off. Answers that still stop at the cap are stored with
`truncated = true` and badged "Truncated" on the run page.

**Nemotron:** always hit 1,500 (answers ~750 words), so 2,500.

**Muse Ember:** always reasons and OpenRouter can't turn that off; at low effort it
used up to 2,487 of 2,500 tokens, so it gets 3,500.

**Qwen on Groq:** Groq's free plan allows this model only 1,000 output tokens per
minute and rejects any request whose max_tokens is above that (HTTP 429 "Request
too large"). Each request is capped at 950 with `reasoning_effort = none`, paced 1
per minute, and an answer cut off at the cap is continued ("continue exactly where
it stopped") up to `maxContinuations = 2` times and joined; `responses.continuations`
records how many. Continuations count toward the daily limit.

Per-model settings live in `lib/models.ts` (`maxOutputTokens`, `reasoningEffort`,
`maxContinuations`); `npm run db:seed` pushes them to the database.

Free limits behind those numbers:
- OpenRouter: 20 req/min, 50 req/day per account shared by all `:free` models (<$10 credits).
- Gemini 3.5 Flash Lite: 15 req/min, 250K tokens/min; daily cap not shown in AI Studio.
- Groq free: 1,000 req/day, 8,000 tokens/min, and 1,000 output tokens/min for qwen3.8-27b (the binding limit).
- OpenRouter budget for one full run: 2 models x 20 prompts = 40 requests, plus a 2-prompt dry run (4) = 44 of 50, 6 kept in reserve (hence daily limit 22).

Pilot runs (`runs.is_pilot`, migration 0005) are excluded from headline metrics and
trends unless no official run exists; the first full run is labelled "Pilot (before token fixes)".

Substitutions: no free DeepSeek or Qwen on OpenRouter and no Llama chat model on
Groq, so Qwen runs on Groq, Meta's Muse Ember replaces Llama, Nemotron was
added, and DeepSeek is sampled manually. The old paid lineup stays in the
database as inactive, not-free rows and as the mock demo's models.

## Analysis (free only)
- `lib/brands.ts` holds tracked brands, aliases and own domains (seeded into `brands`).
- Detection is rule-based (`rule-extract.ts`): whole-word alias match; a brand inside a
  link to its own domain doesn't count. The free model only classifies
  (recommended / mentioned / warned_against) and lists other tools; `verify.ts` drops
  brands the rules didn't find and other names not in the text.
- Classification: Groq Qwen first (reasoning off, 450 output tokens, 2/min), Gemini
  Flash Lite fallback; insight ideas prefer Gemini. Every call is logged in
  `model_calls` and counts toward `daily_limit` with the answers. When both models
  are out, answers stay `pending` until tomorrow.
- Share of voice = AeroLeads' share of "recommended" mentions. Every number shows its
  n; n < 5 is flagged "low sample". Manual samples are a toggle (`?manual=0`) and are
  compared with API answers on shared prompts, never mixed silently.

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
  `npm run radar:run -- --resume <runId>` retries skipped tasks (`--retry-errors` also retries failed ones)
- `npm run radar:analyze -- --run <runId>` — analyze a run, then generate insights
  (`--insights-only`, `--no-insights`); resumable
- `npm test` — unit tests
- `npm run findings:check` — placeholders only, no typed numbers in content/findings.md
- `npm run readme:results` — fill README key results from live data
- `npm run radar:weekly` — create/resume run → process → analyze → insights (GitHub Actions)
- `/admin` — sign in with ADMIN_SECRET to edit prompts

Never print values from `.env.local`; refer to variables by name only.
