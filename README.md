# AI Visibility Radar

Buyers increasingly ask ChatGPT, Claude or Gemini "what's the best tool to find someone's work email?" instead of searching Google, and they act on the shortlist the model gives them. For AeroLeads, a B2B email and phone finder, being in that shortlist is a growth channel in its own right, and nobody measures it. AI Visibility Radar asks free AI models the questions real buyers ask every week, records which tools they recommend (AeroLeads vs Apollo, Hunter, Lusha, Snov.io, RocketReach, Kaspr and ZoomInfo), and turns the gaps into concrete content and outreach actions. It costs $0 to run.

**Live demo:** https://radar.aryaaa.in · [Report](https://radar.aryaaa.in/report) · [Build log](https://radar.aryaaa.in/build-log)

![Report, light](docs/screenshots/report-light.png)

| | |
|---|---|
| ![Landing](docs/screenshots/landing-light.png) | ![Dashboard](docs/screenshots/dashboard-light.png) |
| ![Run detail](docs/screenshots/run-light.png) | ![Insights](docs/screenshots/insights-light.png) |
| ![Dashboard, dark](docs/screenshots/dashboard-dark.png) | ![Report, dark](docs/screenshots/report-dark.png) |

## Key results

Rendered from live data by `npm run readme:results`. No number below is typed by hand.

<!-- results:start -->
_Snapshot of the run of Dec 12, 2026 (4 models, 80 analyzed answers). The [live report](/report) is always current._

| Metric | Value |
|---|---|
| AeroLeads share of voice (of 269 recommendations) | 1.5% |
| AeroLeads rank among tracked brands | 8 of 8 |
| Leader | Apollo (21.2%) |
| Answers recommending AeroLeads | 5% |
| Average position when recommended (n = 4) | #3.0 |
| Prompts with a gap (two or more competitors, no AeroLeads) | 19 of 20 |
| Biggest gap | “What's the best tool to find someone's work email from their LinkedIn profile?”: 4 of 4 answers, won by Hunter, Apollo, Lusha |
| Untracked tools recommended | 140 (top: Cognism, Clay, ZeroBounce, NeverBounce, DropContact) |
| Answers cut off at the output cap | 32 |
| Extraction hand-check (0 answers) | — precision, — recall |
<!-- results:end -->

## How it works

```mermaid
flowchart LR
  P[20 buyer prompts] --> M[Free models<br/>OpenRouter, Gemini, Groq<br/>+ manual web-app samples]
  M --> R[Rule extraction<br/>aliases, word boundaries,<br/>own-domain links ignored]
  R --> L[LLM classification<br/>recommended / named / warned against<br/>free model, temperature 0]
  L --> V[Verification<br/>drop brands the rules didn't find<br/>and names not in the text]
  V --> X[Metrics<br/>share of voice, gaps,<br/>n and low-sample flags]
  X --> I[Insights<br/>gap actions, content ideas,<br/>search queries, new competitors]
```

1. **Prompts.** 20 active buyer-intent questions (discovery, comparison, alternative, how-to), sent exactly as written with no system prompt.
2. **Free models.** Four free API models answer every prompt; ChatGPT, Claude and DeepSeek have no free API, so their answers are pasted by hand from the free web apps.
3. **Rule extraction.** Tracked brands are found by alias matching, never by a model, so a model can't invent a mention.
4. **LLM classification.** A free model labels each found brand as recommended, named only or warned against, and lists other tools it recommends.
5. **Verification.** Claims about brands the rules didn't find are dropped and counted; "other tools" must appear literally in the answer.
6. **Metrics.** Share of voice counts recommendations only. Every number shows its n, and n < 5 is flagged as a low sample.
7. **Insights.** Rule-based cards plus up to 10 free-model ideas, each kept only if every prompt and answer id it cites is real.

## Free-only design and its trade-offs

The project never uses paid models, so it can run every week forever at $0.

| Choice | Why | Trade-off |
|---|---|---|
| Only `:free` OpenRouter models, Gemini on the AI Studio free tier, Groq on the free plan | Zero cost; the runner refuses any model not marked free and stops if a provider reports a cost | The lineup is whatever is free today, not the most-used consumer models |
| No web search | It costs money | Answers reflect training data, not today's web |
| Manual samples for ChatGPT, Claude, DeepSeek (10 prompts each, logged out or incognito) | No free API | Small, hand-collected sample; shown and compared separately, never mixed silently |
| Daily request limits per model below each provider's free limit | Never exceed the free tier | A run can pause at a limit and resume the next day |
| Output caps per model (Muse Ember gets more because it always reasons; Qwen on Groq is continued because Groq caps output per minute) | Avoid cut-off answers within free limits | Some answers may still stop early; they're flagged and counted |

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS v4 · shadcn/ui · Recharts · Supabase (Postgres + RLS) · Zod · Node's built-in test runner · GitHub Actions for the weekly schedule. Built with Claude Code.

## Project structure

```
app/                     routes: landing, /report, /build-log, /dashboard/*, /admin, /api/runs/*
components/              UI (shadcn primitives in ui/, charts/, dashboard/, marketing/, shared/)
content/findings.md      the written findings, with {{placeholders}} filled from live data
lib/
  data.ts, data/         the only data layer pages use (mock or Supabase)
  metrics.ts             every metric, pure and unit-tested
  analysis/              rule extraction, free-model classification, verification
  insights*.ts           rule-based insight cards + verified free-model ideas
  findings/              placeholder registry and checker
  providers/             free model clients (OpenRouter, Gemini, Groq)
  runner.ts, usage.ts    resumable runs, daily-limit accounting
scripts/                 seed, run, analyze, weekly pipeline, findings check, README results
supabase/migrations/     SQL, run in order in the Supabase SQL Editor
tests/                   unit tests on six hand-made answers
.github/workflows/       weekly-radar.yml (weekly run + manual trigger)
```

## Local setup

1. **Requirements:** Node 22+ and a free [Supabase](https://supabase.com) project.
2. **Install:** `npm install`
3. **Environment:** `cp .env.example .env.local` and fill in the values (table below).
4. **Free API keys:**
   - OpenRouter: create a key at openrouter.ai; no credits needed for `:free` models.
   - Gemini: create a key in Google AI Studio and leave billing **off**, so it stays on the free tier.
   - Groq: create a key at console.groq.com on the free plan with no payment method.
5. **Database:** in the Supabase SQL Editor, run the migrations in order:
   `0001_init.sql`, `0002_runner.sql`, `0003_truncation.sql`, `0004_analysis.sql`, `0005_pilot_runs.sql`.
6. **Seed:** `npm run db:seed` (prompts, the free model lineup, tracked brands).
7. **Run:** `npm run dev` and open http://localhost:3000. Without `DATA_SOURCE=supabase` the site shows seeded demo data.
8. **Collect data:** `npm run radar:run -- --dry-run` (a small test), then `npm run radar:run` and `npm run radar:analyze`.

## Environment variables

| Name | Purpose |
|---|---|
| `DATA_SOURCE` | `supabase` for live data, `mock` (default) for demo data |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key, used for reads (RLS allows reads only) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key, server-only, used for writes |
| `ADMIN_SECRET` | Password for /admin (prompt editing, runs, manual answers, review) |
| `OPENROUTER_API_KEY` | OpenRouter key for the free models |
| `GEMINI_API_KEY` | Google AI Studio key (free tier, no billing) |
| `GROQ_API_KEY` | Groq key (free plan) |
| `APP_URL` | Public site URL for link previews and OpenRouter attribution |

### Weekly schedule (GitHub Actions)

`.github/workflows/weekly-radar.yml` runs every Monday at 06:00 UTC and can be started by hand (Actions → Weekly radar run → Run workflow, with mode `auto`, `resume` or `analyze`). It creates the run, collects answers, analyzes them and generates insights. If a free daily limit is hit it stops cleanly and the job summary shows the resume command and when each limit resets.

Add these **repository secrets** (Settings → Secrets and variables → Actions): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and optionally `APP_URL`.

## npm scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (rule extraction, verification, metrics, findings check) |
| `npm run db:seed` | Seed prompts, models and brands (idempotent) |
| `npm run radar:run` | Full run; `-- --dry-run [--all-models]` for a test, `-- --resume <id> [--retry-errors]` to continue |
| `npm run radar:analyze` | Analyze a run and generate insights (`-- --run <id>`, `--insights-only`) |
| `npm run radar:weekly` | The whole weekly pipeline (used by GitHub Actions) |
| `npm run findings:check` | Fails if `content/findings.md` has an unknown placeholder or a typed number |
| `npm run readme:results` | Fill the README's key results from live data |

## Methodology and limitations

In short: one answer per prompt and model per run, from free models without web search, plus a small hand-collected sample from free web apps. API answers aren't the same as consumer-app answers, the sample is small, answers vary between runs and over time, and the prompts are written by us. Extraction accuracy is checked by hand on 15 answers per run. The full methodology, model ids and limitations are in the [report](/report).

## Build log

Every prompt used to build this with Claude Code is published verbatim, with a summary of what was done: [/build-log](/build-log) (source: [PROMPTS.md](PROMPTS.md)).

## What I'd do next

- Run each prompt several times per week to measure answer variance instead of relying on one sample.
- Add tagged links (UTM) to AeroLeads pages cited in AI answers, to tie visibility to traffic and signups.
- Track the untracked tools that keep coming up, and add their pages as competitors.
- Re-check the free model lineup monthly and add free models as they appear.
- Sample consumer apps with web search on, to compare with the training-data-only answers here.
