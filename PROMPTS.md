# Prompt log

Every task given to Claude, verbatim, with a short summary of what was done. Newest at the bottom.

---

## 1

```text
I'm building "AI Visibility Radar", a tool that measures how often AI models
(Claude, GPT, Gemini, Llama, DeepSeek, Qwen, Perplexity) recommend AeroLeads,
a B2B email/phone finder, versus competitors (Apollo, Hunter, Lusha, Snov.io,
RocketReach, Kaspr, ZoomInfo) when asked real buyer questions. It's a growth
tool for "AI-search visibility": find where AeroLeads is missing from AI
answers, and what to do about it.

SKILLS: Use the frontend-design skill for all design decisions in this task.
After building, use the webapp-testing skill to open every page in a browser,
check for console errors and layout problems at 1440px and 390px widths, and fix
what you find.

STEP 1 — Project rules. Create CLAUDE.md with: project goal, stack, folder
conventions, the design system below, and these rules:
1. After every task I give you, append my prompt verbatim plus a short summary
   of what you did to PROMPTS.md (numbered, newest at bottom). Start with this
   prompt as #1.
2. Never hardcode API keys; use .env.local and document variables in .env.example.
3. Small, typed, reusable components and functions. Ask before adding
   dependencies beyond the stack below.
4. Use the frontend-design skill for any UI work in future tasks.

STEP 2 — Build the complete frontend using MOCK DATA ONLY (no backend yet).
Stack: Next.js (App Router, in the current folder, no src/ directory) +
TypeScript + Tailwind + shadcn/ui + Recharts + lucide-react.

DESIGN SYSTEM — strict black and white, professional B2B SaaS:
- Monochrome only: black, white, and a neutral gray scale. No brand colors,
  no gradients. Hierarchy comes from typography, weight, spacing and borders.
- Light mode: white background, black text. Dark mode: true black background,
  white text. Both must look intentional, not inverted afterthoughts.
- Charts: AeroLeads in solid black (white in dark mode), competitors in grays.
  Never rely on color alone: label bars directly and use patterns or labels
  where needed. Heatmap uses a grayscale intensity scale with values printed.
- Typography: a clean sans for UI, a mono font for numbers and data labels.
  Large, confident numbers on stat cards. Thin 1px borders, generous whitespace,
  subtle hover states.

ACETERNAL COMPONENTS (https://components.aceternal.in/components/). They
install with the shadcn CLI after shadcn/ui is initialized. Read each
component's docs page before using it.
1. Chapter Rail — install:
   npx shadcn@latest add https://components.aceternal.in/r/chapter-rail.json
   Use it ONLY on long scrolling pages: "/" and "/report". Wrap each top-level
   section in <section data-chapter="Title"> (1–3 word titles, 4–8 chapters,
   first one is the hero). Import with:
   import { ChapterRail } from "@/components/chapter-rail";
   Keep its default white + "difference" blend so it works in both themes.
   On those pages only: add ~170px right padding at desktop widths so titles
   don't overlap content, set its `top` prop to clear the navbar, and hide the
   native scrollbar (it has its own ruler). Don't use it in /dashboard.
2. Pinned Steps (https://components.aceternal.in/components/pinned-steps/) for
   the "How it works" section on "/".
3. Fit Title (https://components.aceternal.in/components/fit-title/) for the
   hero headline on "/".
4. Running Head (https://components.aceternal.in/components/running-head/) on
   "/report" if it fits the long-document layout.
5. Notification Stack
   (https://components.aceternal.in/components/notification-stack/) for
   in-app notifications in /dashboard (e.g. "Prompt saved", "Run queued").
Get each install command from its docs page. If a component conflicts with
the black and white theme or hurts readability, tell me instead of forcing it.

DATA LAYER (backend plugs in later):
- /lib/types.ts: types for Prompt (id, text, category: discovery | comparison |
  alternative | how-to, active), Model (id, openrouterId, displayName,
  hasWebSearch), Run (id, startedAt, finishedAt, status, costEstimate),
  Response (id, runId, promptId, modelId, rawText, citedUrls, latencyMs),
  Mention (id, responseId, brand, position, sentiment, verified).
- /lib/mock-data.ts: 40 buyer-intent prompts written the way a sales manager
  or recruiter would actually ask, 7 models, 4 weekly runs showing a trend,
  and responses/mentions with realistic variation per model.
- /lib/data.ts: pages read data ONLY through async functions here
  (getDashboardStats, getShareOfVoice, getBrandModelMatrix, getGapList,
  getTrend, getRuns, getRunDetail, getPrompts, getInsights). They return mock
  data now; later I'll swap them to Supabase without touching UI code.
- /lib/metrics.ts: pure functions that compute share of voice, average
  position, mention rate and the gap list from raw mentions. Don't hardcode
  computed numbers; compute them.

PAGES:
1. "/" — Landing page with ChapterRail. Chapters: Intro (Fit Title hero),
   Problem (buyers now ask AI which tool to use), How it works (Pinned Steps:
   ask models → extract & verify mentions → find gaps & act), Preview (headline
   numbers + one chart), Report (CTA to /dashboard and /report).
2. "/dashboard" — Sidebar layout. Headline cards (AeroLeads share of voice,
   average position, # prompts where AeroLeads appears, best and worst model
   for AeroLeads); share-of-voice bar chart by brand; brand × model heatmap
   table of mention rates; gap list (prompts where ≥2 competitors are
   recommended but AeroLeads isn't); line chart of AeroLeads share of voice
   across runs. Filters: run selector and model selector.
3. "/dashboard/prompts" — Prompt bank table: search, filter by category,
   toggle active, add/edit/delete in a dialog (local state for now), with
   Notification Stack confirmations.
4. "/dashboard/runs" — Run history table; "/dashboard/runs/[id]" run detail:
   per prompt × model, the response text with brand mentions highlighted
   (bold/underline, not color), position, sentiment, cited URLs, and a
   verified/unverified badge. A disabled "Start new run" button with tooltip
   "Coming soon".
5. "/dashboard/insights" — Top cited domains (flag listicles and review
   directories as outreach targets) and content recommendations per gap,
   each linking to the prompt and URLs it came from.
6. "/report" — Public, read-only long-form report with ChapterRail. Chapters:
   Summary, Share of voice, By model, Gaps, Actions, Methodology (prompts,
   models, date, how verification works, limitations). No admin controls.

QUALITY: light/dark toggle, fully responsive, loading skeletons and empty
states on every page, accessible focus states, respects reduced motion. Show
a small "Demo data" badge wherever data appears, since none of it is real yet.

Plan first and show me the plan, including the folder structure and which
Aceternal components go where. After implementing: run build and lint, fix
errors, run the webapp-testing checks, then summarize what you built and how
to run it.
```

**Summary.** Planned the design and architecture (approved with "do directly"), then:

- Scaffolded Next.js 16 (App Router, Cache Components) with TypeScript, Tailwind v4,
  shadcn/ui (radix), Recharts, lucide-react and next-themes (approved). Wrote
  `CLAUDE.md`, `.env.example` and this file.
- Installed all five Aceternal components. Patched Notification Stack to monochrome
  (its unread dot was hard-coded blue and icon tiles a blue gradient). Running Head is
  shown on `/report` below 1024px only, where ChapterRail is hidden.
- Data layer: `lib/types.ts`, seeded deterministic `lib/mock-data.ts` (40 prompts,
  7 models, 4 weekly runs, 1,120 responses, cited sources), pure `lib/metrics.ts`,
  and `lib/data.ts` with every function the UI uses.
- Pages: landing, dashboard overview with URL-based run/model filters, prompt bank
  (local add/edit/delete/toggle with notifications), run history, run detail with
  underlined mentions, insights (cited domains + one action per gap), public report.
  Loading skeletons, empty states, Demo data badges and a light/dark toggle throughout.
- `npm run lint` and `npm run build` pass. Playwright checks of every page at 1440px and
  390px in light and dark found no console errors or horizontal overflow; fixed
  uneven heatmap columns, misaligned stat cards, a tall mobile hero and clipped step
  visuals found in screenshots.


---

## 2

```text
NEXT_PUBLIC_SUPABASE_URL=<redacted>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<redacted>
SUPABASE_SERVICE_ROLE_KEY=<redacted>
ADMIN_SECRET=<redacted>
DATA_SOURCE=<redacted>

Create .env.local with this content and dont add the values of it in prompt.md only this prompt must come not the values (pasted) , Run git status and make sure .env.local does not appear in the list
```

**Summary.** Created `.env.local` with the supplied values (file mode 600). `git status`
does not list it; `git status --ignored` shows it as ignored via the `.env*` rule in
`.gitignore`. Secret values are not recorded here or in any committed file.

---

## 4

```text
Prompt 2 — Connect Supabase. My Supabase credentials and ADMIN_SECRET are
already in .env.local (read variable names from there; never print the values).

1. SUPABASE CLIENTS
- Install @supabase/supabase-js and @supabase/ssr.
- /lib/supabase/server.ts: a server-only client using SUPABASE_SERVICE_ROLE_KEY
  (import "server-only" so it can never reach the browser).
- /lib/supabase/public.ts: a read-only client using the anon key.

2. DATABASE SCHEMA — write /supabase/migrations/0001_init.sql (do NOT run it;
I'll run it in the Supabase SQL Editor):
- prompts (id uuid pk, text, category with check constraint: discovery |
  comparison | alternative | how-to, active boolean, created_at)
- models (id uuid pk, openrouter_id unique, display_name, has_web_search,
  active, created_at)
- runs (id uuid pk, started_at, finished_at, status with check constraint:
  queued | running | completed | failed, cost_estimate numeric, error text)
- responses (id uuid pk, run_id fk → runs on delete cascade, prompt_id fk,
  model_id fk, raw_text, cited_urls jsonb default '[]', latency_ms,
  created_at; unique (run_id, prompt_id, model_id))
- mentions (id uuid pk, response_id fk → responses on delete cascade, brand,
  position int, sentiment with check constraint: positive | neutral |
  negative, verified boolean)
- Indexes on every foreign key and on mentions(brand).
- Enable Row Level Security on ALL tables. Policies: public SELECT on all
  tables (the report is public). No INSERT/UPDATE/DELETE policies at all;
  every write goes through the server with the service role key.
- Add comments in the SQL explaining each table.
Keep /lib/types.ts in sync with this schema (camelCase in TS, snake_case in
SQL, with mapper functions in one place).

3. SEED SCRIPT — scripts/seed.ts (run with npx tsx):
- Insert the 40 prompts from /lib/mock-data.ts.
- Insert 7 models. Look up the CURRENT model IDs on openrouter.ai/models
  (don't guess from memory): one each for Claude, GPT, Gemini, Llama,
  DeepSeek, Qwen, and a Perplexity Sonar model with web search. Note the
  IDs and today's date in CLAUDE.md.
- Idempotent: safe to run twice (upsert on prompt text / openrouter_id).
- Add "db:seed" to package.json scripts.

4. DATA LAYER SWITCH
- /lib/data.ts reads DATA_SOURCE ("mock" | "supabase") and calls either the
  existing mock functions or new Supabase implementations in
  /lib/data/supabase.ts. Same function names and return types, so no UI
  component changes.
- Supabase implementations fetch raw rows and reuse the SAME functions from
  /lib/metrics.ts. No duplicate metric logic in SQL.
- With DATA_SOURCE=supabase and no runs yet, every page shows a proper empty
  state ("No runs yet — the first run will appear here"), not errors or
  zeros pretending to be data.
- The "Demo data" badge only shows when DATA_SOURCE=mock.

5. PROMPT BANK BECOMES REAL
- Add/edit/delete/toggle on /dashboard/prompts use Next.js server actions with
  the server client. Validate input with Zod.
- Protect all writes: a simple /admin page where I enter ADMIN_SECRET, which
  sets an httpOnly, secure, sameSite cookie. Server actions reject writes
  without a valid cookie. Viewing stays public. Show an "Admin" / "View only"
  indicator in the sidebar.
- Use the Notification Stack component for success/error messages.

6. CHECKS
- Update .env.example with every variable name (no values).
- Run build and lint and fix errors.
- Then STOP and tell me exactly what to do in Supabase (run the migration,
  run the seed). After I confirm, use the webapp-testing skill to test all
  pages with DATA_SOURCE=supabase (empty states, adding and deleting a
  prompt as admin, rejected write when not admin) and with DATA_SOURCE=mock.
Plan first.
```

Follow-ups in the same task: "go-ahead and paste/run the sql code from given sql
files in sql editor of supabase aswell then run npm run db:seed", then "done".

**Summary.** Planned, then built:

- **Supabase:** server-only service-role client and anon read client; migration
  `supabase/migrations/0001_init.sql` (5 tables, checks, FK indexes, RLS with public
  read and no write policies, comments). Added a unique index on `prompts.text` and
  made `responses.prompt_id` `on delete set null` so deleting a prompt keeps history.
  The migration was run by the user in the SQL Editor (no browser or DB access here).
- **Types and mappers:** `lib/types.ts` gained `createdAt`, `active`, `error`; all
  row ↔ domain conversion lives in `lib/supabase/mappers.ts`.
- **Seed:** `npm run db:seed` inserts 40 prompts and 7 models; verified idempotent
  (second run: 0 new). Model IDs checked against the OpenRouter API on 2026-12-12 and
  recorded in `lib/models.ts` and `CLAUDE.md`.
- **Data layer:** `lib/data.ts` switches on `DATA_SOURCE`; mock and Supabase share
  `lib/data/views.ts` and `lib/metrics.ts`. Supabase reads are paginated, cached with
  a tag and refreshed after writes. Run-dependent reads return `null`, and every
  page shows "No runs yet". Demo badge and demo copy only render in mock mode.
- **Prompt bank:** Zod-validated server actions behind an `/admin` sign-in that sets
  a signed, expiring httpOnly/secure/sameSite=strict cookie (never the secret).
  Sidebar shows Admin / View only; controls are disabled when viewing; Notification
  Stack reports success and errors.
- **Checks:** lint and build pass in both modes. Verified with curl that the anon key
  can read but not write. Playwright: Supabase mode 18/18 (empty states, add/delete
  as admin with database checks, duplicate rejected, write rejected after the admin
  cookie is removed); mock mode 15/15 plus all pages at 1440/390 in light and dark
  with no console errors. Fixed along the way: duplicate rows after add, and a
  `Date.now()` prerender error in the admin check (now behind `io()`).
