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
- No paid web search, no paid fallbacks, no "just this once". The only search API is
  Serper's free signup credits (Radar Actions), capped at 20 searches per run (15 for Community Radar, 12 for
  the Content Engine). YouTube Data API v3 (free quota, no billing) is used only by the Content Engine, ≤6 searches per run.
- Before adding a model, confirm it is free and set `daily_limit` under the
  provider's free limit with a safety margin.

## Stack
- Next.js 16 (App Router, Cache Components on, no `src/` dir) + TypeScript
- Tailwind CSS v4 + shadcn/ui (radix base, `components/ui`)
- Recharts (charts), lucide-react (icons), next-themes (light/dark)
- Supabase (`@supabase/supabase-js`; `@supabase/ssr` installed for future auth), Zod, server-only
- Aceternal components (copied source in `components/`): chapter-rail,
  fit-title, pinned-steps, running-head, notification-stack
- Motion (`motion/react`) + free Aceternity UI components installed with the shadcn CLI
  (`@aceternity` registry, source in `components/ui/`, patched to monochrome): resizable-navbar,
  bento-grid, infinite-moving-cards. Only on `/actions`. Never Aceternity Pro code or assets.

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
  actions/page.tsx       Actions landing page (own floating navbar, no sidebar)
  actions/(modules)/     Radar Actions (same sidebar): index-health, mention-gaps, community, content, growth-plan
                         (each + export CSV route); the route group keeps their URLs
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
lib/actions/index-audit/ Radar Actions module 1: robots, sitemap, fetcher, html, check, issues, audit, store, read
content/index-audit/     latest.json: committed snapshot of the last CLI audit
scripts/index-audit.ts   npm run actions:index-audit
lib/actions/mention-gaps/ module 2: keywords, serper, page (brands/author/type/score), facts, pitch, run, store, read, report
content/mention-gaps/    latest.json: public snapshot (no authors, contacts or drafts)
scripts/mention-gaps.ts  npm run actions:mention-gaps
lib/actions/community/   module 3: threads (queries, parsing, intent, score), reply, run, store, read, report
content/community/       latest.json: public snapshot (no drafts)
scripts/community.ts     npm run actions:community
lib/actions/content/     module 4: signals, topics (rules + score), weights (learning loop), drafts (prompts, checks,
                         quality), youtube, run, store, read, report, validation
content/content-engine/  latest.json: public snapshot (signals, topics, scores, weights; no drafts)
scripts/content.ts       npm run actions:content
lib/actions/vendors.ts   vendor-domain tagging; lib/actions/run-log.ts run logs
lib/actions/summary.ts   headline numbers of all modules (pure); load.ts loads them (+ radar share, answer excerpts)
lib/actions/excerpts.ts  real ≤20-word lines from the latest run recommending a competitor (pure, tested)
components/actions/home/ /actions landing: hero card, excerpt row, bento, how-it-works, count-up (reduced motion = end state)
lib/actions/growth-plan/ tasks.ts: the founder's list in 7 groups + triage rows (words only)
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

## Phase 2: Radar Actions (started 2026-12-14)
The radar found AeroLeads gets about 1.4% of AI recommendations. The founder shared
his marketing task list; Radar Actions prototypes the most important automatable
tasks for the US market. Same stack, black and white design, free-only rule and
PROMPTS.md logging. Routes live under `/actions/*` (same sidebar as the dashboard,
"Radar actions" group); code under `lib/actions/<module>/`, components in `components/actions/`.

Rules for every module:
- Production basics: typed errors with plain messages (missing tables/migration, busy lease, Serper key/limit),
  timeouts (20 s), a run log per run (`lib/actions/run-log.ts`, `log` jsonb from migration 0008, admin-only panel),
  Zod-validated admin routes, unknown CLI flags rejected, `app/actions/error.tsx`. Reads use `select("*")` so
  pages keep working on tables from before the latest migration.
- Real data only. Never invent numbers, emails, authors or page content.
- Nothing is posted or sent automatically: tools produce lists and drafts for a human to approve.
- Respect robots.txt, at most 1 request per second per domain (`lib/actions/index-audit/fetcher.ts`
  paces per host), a clear user agent, capped sample sizes. Never retry with another user
  agent or try to get past bot protection; record it instead.
- No fake accounts, vote manipulation or paid links. Free sources only.

Modules:
1. **Index Health Audit** `/actions/index-health` (built). robots.txt → sitemap index →
   sections → URL pool (≤1,000 per section, hash order) → deterministic sample (≤300, spread
   evenly across sections) → per-page checks (status, redirects, noindex, canonical, title,
   description, H1, main-text words, internal links, response time, MinHash fingerprint) →
   cross-page issues (duplicate titles/descriptions, near-duplicates within a section) →
   ranked fixes + CSV. Outside-in only: no Search Console. Storage: migration 0006
   (`index_audits`, `index_audit_urls`); until it has an audit the page shows the committed
   snapshot `content/index-audit/latest.json` (real crawl output, not demo data).
   `npm run actions:index-audit` (CLI, ~6 min) or the admin "Run audit" button
   (`POST /api/actions/index-audit`, 50 s chunks, lease lock). First run: Cloudflare served a
   bot challenge on the programmatic templates (/in/, /c/, /company/, /list/).
   "AI crawler access" panel (`ai-crawlers.ts`): reads the stored robots.txt text for 8 AI
   crawlers (allowed / blocked / not mentioned). Never spoofs a crawler's user agent.
2. **Mention Gap Finder** `/actions/mention-gaps` (built). Search: Serper.dev (Google, `gl=us`,
   free signup credits with no card; Brave now needs a card, Google's JSON API is closed to new
   users). Keywords: 12 fixed US buyer searches + up to 6 radar gap questions (uncached
   `freshSnapshot()`), max 20 searches per run. Top 10 results each, vendor sites
   (tracked brands' domains) and communities excluded, ≤100 pages fetched politely
   (`AIVisibilityRadar-MentionGaps/1.0`). Per page: tracked brands (exact casing or a link to
   their domain), AeroLeads present, page type, "vendor blog" heuristic (the site lists its own
   product; −20 score), author and contact / write-for-us link only as published on the page.
   Score = competitors×8 + position + type. Top 20 get a pitch drafted by a free model (Gemini
   first, Groq fallback, logged as `insight` calls) from the article's H1, the tools it lists and
   AeroLeads facts quoted from aeroleads.com marketing pages; `verifyPitch` rejects unknown fact
   ids, stray numbers, prices without a pricing fact, emails, a missing title or link. UTM:
   `utm_source=outreach&utm_content=<site>`. Migration 0007: `mention_gap_runs`,
   `mention_gap_pages` (public read) and `mention_gap_contacts` (authors, contacts, drafts: RLS
   on, no policy, admin only via service role). Public snapshot `content/mention-gaps/latest.json`;
   admin data also in git-ignored `.private/mention-gaps-latest.json` until uploaded
   (`npm run actions:mention-gaps -- --upload`). Admin "Run" button: `POST /api/actions/mention-gaps`.
   Vendor tagging (`lib/actions/vendors.ts`): hand-checked vendor domains, domains matching a tracked or
   discovered brand (minus publishers like G2/Capterra), or the page heuristic; independent sites rank first
   (`-- --rerank` re-tags a stored run without new searches).
3. **Community Radar** `/actions/community` (built). Serper only (≤15 searches: 8 `site:reddit.com` + 4
   `site:quora.com`, US, Google's "past 6 months" filter). Reddit and Quora pages are NEVER fetched: only the
   result's title, snippet, URL, date and comment count. With a time filter Google returns many links as
   `google.com/goto?` redirects; robots.txt disallows `/goto?`, so the tool never follows them. Instead each one
   gets an exact-title `site:` search without the time filter (which returns direct links), using the searches left
   under the cap (`-- --resolve-links` spends up to 15 on a stored run); a match needs the same title (a longer title
   only if Google cut ours with "..."). Threads still without a direct URL are dropped. Per thread: platform, community,
   competitors (rules), intent (recommendation / comparison / complaint / other, rules), score = recency +
   intent + competitors + AeroLeads not named + position; "other" is never ranked. Top 20 get a reply drafted by a
   free model from AeroLeads facts reused from the latest Mention Gap run; `verifyReply` requires the exact line
   "Disclosure: I work at AeroLeads." and rejects stray numbers/prices/links/emails/vote requests. UTM
   `utm_source=reddit|quora&utm_content=<community>`. Migration 0008: `community_runs`, `community_threads`
   (public read), `community_drafts` (admin only). Snapshot `content/community/latest.json`; drafts in
   `.private/community-latest.json` until `npm run actions:community -- --upload`.
4. **Content Engine** `/actions/content` (built). Signals (US): ≤12 Serper searches (the Mention Gap buyer keywords;
   "People also ask" + related searches come in the same response), ≤6 YouTube Data API searches (last 180 days) + 1
   videos.list call for views (~610 of 10,000 free units), the latest Community threads (intent ≠ other) and the radar's
   gap questions. Topics by rules (`topics.ts`): kind (alternative / comparison / best / free / pricing / accuracy /
   how_to / general) + subject (tool(s) or need); "Apollo"/"Hunter" need exact casing unless the search named them; a
   topic needs 2+ signals; "general" topics are shown, never drafted. Score (0–100) = sources ≤30 + volume ≤20 + recency
   ≤20 + competitors ≤15 + AeroLeads missing 15, × the learned kind weight. Top 5 get 4 drafts each (LinkedIn post,
   YouTube title + thumbnail + 60 s script + description, blog/comparison outline, Reddit answer with the disclosure
   added by code) from free models (Gemini first, Groq fallback) using only Mention Gap facts; `verifyDraft` rejects
   unknown facts, missing/duplicate/extra links, emails, unsupported superlatives about AeroLeads, stray numbers and
   prices; `qualityScore` = hook + specificity + facts + CTA (25 each). UTM `utm_source=<format>&utm_medium=content&
   utm_campaign=content-engine&utm_content=<topic>`. Admin server actions (Zod, `isAdmin`): approve / edit (re-checked) /
   reject, schedule, mark published, results (views, clicks, signups). Learning loop (`weights.ts`): rate = (clicks +
   5 × signups) / views per topic kind and format, weight = 1 + n/(n+3) × (rate/overall − 1) clamped 0.5–2, stored with
   each run and shown with its reason. Migration 0009: `content_runs`, `content_signals`, `content_topics` (public
   read), `content_drafts` (admin only: drafts, review, calendar, results). Snapshot `content/content-engine/latest.json`;
   drafts in `.private/content-latest.json` until `--upload` (refused if the stored run already has reviews). Daily
   schedule: `.github/workflows/content-daily.yml`, off until the repo variable `CONTENT_DAILY=true`. `/actions` shows
   "Today's 5 best content ideas".
5. **Growth Plan** `/actions/growth-plan` (built): the report for the founder. His sheet summarized in 7
   groups, a triage table in his column format (task, status Do now / Later / Skip, priority, next action,
   accounts, agent access, agent plan) in `lib/actions/growth-plan/tasks.ts` (words only, no staff names or
   personal accounts), the 4 built tools with live numbers, key findings, quick wins, polite skips, first 30 days.
   Every number comes from `lib/actions/summary.ts` (`summarizeActions`, pure) via `lib/actions/load.ts`.
   `/actions` is a landing page (floating pill navbar, animated hero card with the real share, drifting real
   answer excerpts, bento of the 4 actions with live numbers and today's 5 content ideas, auto-advancing steps,
   count-up stat tiles, call to action); the landing page has an "Actions" section and the
   top menu an "Actions" link.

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
- `npm run actions:index-audit` — Index Health Audit of aeroleads.com (`--sample N` ≤ 300, `--no-db`);
  saves to Supabase when migration 0006 is run, always writes content/index-audit/latest.json
- `npm run actions:mention-gaps` — Mention Gap Finder (≤20 Serper searches, ~100 pages, 20 drafts);
  `-- --upload` stores the last local run in Supabase; `-- --rerank` re-tags vendors and re-ranks it
- `npm run actions:community` — Community Radar (≤15 Serper searches, 20 reply drafts); `-- --upload`,
  `-- --redraft`, `-- --resolve-links`
- `npm run actions:content` — Content Engine (≤12 Serper + ≤6 YouTube searches, 20 drafts); `-- --upload`,
  `-- --redraft`, `-- --regroup` (re-apply topic rules, no searches), `-- --schedule` (must save to Supabase)
- `/admin` — sign in with ADMIN_SECRET to edit prompts

Never print values from `.env.local`; refer to variables by name only.
