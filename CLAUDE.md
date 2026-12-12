@AGENTS.md

# AI Visibility Radar

## Goal
Measure how often AI models (Claude, GPT, Gemini, Llama, DeepSeek, Qwen, Perplexity)
recommend **AeroLeads** (B2B email/phone finder) versus competitors (Apollo, Hunter,
Lusha, Snov.io, RocketReach, Kaspr, ZoomInfo) when asked real buyer questions. Find
where AeroLeads is missing from AI answers and what to do about it.

Current state: frontend complete; Supabase connected for storage. `DATA_SOURCE`
picks `mock` (seeded demo data, default) or `supabase`. Runs are not executed yet
(OpenRouter integration comes later).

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
  admin.ts               signed httpOnly admin cookie
  validation.ts          Zod schemas for every write
  sources.ts             classifies cited URLs (listicle, review site, ...)
supabase/migrations/     SQL, run manually in the Supabase SQL Editor
scripts/seed.ts          npm run db:seed (idempotent)
```
- Pages read data only through async functions in `lib/data.ts`.
- Never hardcode computed numbers; compute them in `lib/metrics.ts`.
- Dashboard filters (`run`, `model`) live in URL search params.
- Run-dependent reads return `null` when no runs exist; pages show `<NoRunsYet />`.
- Writes: server actions only, guarded by `isAdmin()`, validated with Zod, then
  `updateTag(DATA_TAG)`. Database writes use the service role client; RLS has no
  write policies.

## Models (OpenRouter)
Checked against https://openrouter.ai/api/v1/models on **2026-12-12**. Source of truth: `lib/models.ts`.

| Family | OpenRouter id | Web search |
|---|---|---|
| Claude | `anthropic/claude-sonnet-5.5` | no |
| GPT | `openai/gpt-6.3-astra` | yes, via OpenRouter web plugin |
| Gemini | `google/gemini-4-hydrogen` | yes, via OpenRouter web plugin |
| Llama | `meta-llama/llama-4-maverick` (newest Llama listed) | no |
| DeepSeek | `deepseek/deepseek-v4.1-flash` | no |
| Qwen | `qwen/qwen4-max` | no |
| Perplexity | `perplexity/sonar-pro` | yes, native |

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
- `/admin` — sign in with ADMIN_SECRET to edit prompts

Never print values from `.env.local`; refer to variables by name only.
