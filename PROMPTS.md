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

Pasted environment variable template (values were placeholders; omitted here):

```text
NEXT_PUBLIC_SUPABASE_URL=<redacted>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<redacted>
SUPABASE_SERVICE_ROLE_KEY=<redacted>
ADMIN_SECRET=<redacted>
DATA_SOURCE=<redacted>
```

**Summary.** Documented `DATA_SOURCE`, the Supabase keys, `ADMIN_SECRET` and
`OPENROUTER_API_KEY` in `.env.example` with notes on which are server-only. The user
stopped the task before it was committed.

---

## 3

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
