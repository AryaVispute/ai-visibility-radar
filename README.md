# AI Visibility Radar

**Live demo:** [radar.aryaaa.in](https://radar.aryaaa.in) · [Report](https://radar.aryaaa.in/report) · [Dashboard](https://radar.aryaaa.in/dashboard) · [Build log](https://radar.aryaaa.in/build-log)

## What is this?

More and more people ask an AI chatbot which tool to buy instead of searching Google. AI Visibility Radar checks what those chatbots say. It asks free AI models the questions real buyers ask about finding emails and phone numbers. Then it counts how often they recommend **AeroLeads** compared with competitors like Apollo, Hunter, Lusha, Snov.io, RocketReach, Kaspr and ZoomInfo. Finally, it shows where AeroLeads is missing and what to do about it. It costs $0 to run.

![Report, light](docs/screenshots/report-light.png)

## A simple example

A salesperson opens ChatGPT and types: *"What's the best tool to find someone's work email?"*

The AI answers with a short list: say, Hunter, Apollo and Lusha. The salesperson tries one of those and never hears about AeroLeads. **If AeroLeads isn't on that list, AeroLeads loses that buyer without ever knowing it.**

This tool asks that question, and many like it, automatically, and records who made the list.

## Why it matters for AeroLeads

AI answers are becoming a new kind of search results page, and there's only room for a few names on it. Being one of those names is a growth channel, just like ranking on Google. Right now almost nobody measures it. This project gives AeroLeads a number to track week by week, a list of the exact questions where it's missing, and concrete actions to fix them.

## How it works

1. **Ask questions.** 20 real buyer questions, like "Apollo vs Lusha for phone numbers?", sent exactly as written.
2. **Collect AI answers.** Four free AI models answer every question. A few answers from the free ChatGPT, Claude and DeepSeek apps are added by hand.
3. **Find which tools were recommended.** Simple rules find every brand name in each answer. Then a free AI model labels each one: recommended, just mentioned, or warned against.
4. **Double-check, so the AI can't invent brands.** If the AI labels a brand that the rules didn't find in the text, that claim is thrown out and counted.
5. **Show scores, gaps and actions.** Share of voice, the questions where AeroLeads is missing, new competitors, and suggested next steps.

```mermaid
flowchart LR
  P[20 buyer questions] --> M[Free AI models<br/>+ a few manual answers<br/>from free web apps]
  M --> R[Rules find<br/>brand names]
  R --> L[Free AI labels them<br/>recommended / mentioned /<br/>warned against]
  L --> V[Double-check<br/>drop anything not<br/>really in the text]
  V --> X[Scores and gaps]
  X --> I[Insights and<br/>next steps]
```

## Key results

These numbers come straight from the live data (`npm run readme:results`). None of them is typed by hand. The full picture is in the [live report](https://radar.aryaaa.in/report).

<!-- results:start -->
_Snapshot of the run of Dec 13, 2026 (4 models, 78 analyzed answers). The [live report](https://radar.aryaaa.in/report) is always current._

| Metric | Value |
|---|---|
| AeroLeads share of voice (of 277 recommendations) | 1.4% |
| AeroLeads rank among tracked brands | 8 of 8 |
| Leader | Apollo (22.4%) |
| Answers recommending AeroLeads | 5% |
| Average position when recommended (n = 4) | #3.0 |
| Prompts with a gap (two or more competitors, no AeroLeads) | 19 of 20 |
| Biggest gap | “What's the best tool to find someone's work email from their LinkedIn profile?”: 4 of 4 answers, won by RocketReach, Apollo, Hunter |
| Untracked tools recommended | 161 (top: Cognism, Clay, MillionVerifier, ZeroBounce, Findymail) |
| Answers cut off at the output cap | 4 |
<!-- results:end -->

The manual answers from the ChatGPT, Claude and DeepSeek web apps are a small qualitative sample: 3 prompts in each app. They're shown separately in the report and never mixed into these numbers.

## How to use it

If you're visiting for the first time, open these pages in this order:

| Page | What it shows |
|---|---|
| [Report](https://radar.aryaaa.in/report) | The whole story on one page: results, gaps, actions and method. Start here. |
| [Dashboard](https://radar.aryaaa.in/dashboard) | The key numbers and charts, with filters for run and model. |
| [Runs](https://radar.aryaaa.in/dashboard/runs) | Every run. Click one to read each AI answer, with brand names underlined. |
| [Insights](https://radar.aryaaa.in/dashboard/insights) | Gaps, new competitors, and content and outreach ideas. |
| [Build log](https://radar.aryaaa.in/build-log) | Every prompt I gave Claude Code to build this, in order. |

| | |
|---|---|
| ![Landing](docs/screenshots/landing-light.png) | ![Dashboard](docs/screenshots/dashboard-light.png) |
| ![Run detail](docs/screenshots/run-light.png) | ![Insights](docs/screenshots/insights-light.png) |
| ![Dashboard, dark](docs/screenshots/dashboard-dark.png) | ![Report, dark](docs/screenshots/report-dark.png) |

## Visitor vs admin

| | Visitor | Admin |
|---|---|---|
| View the report, dashboard, runs, insights and build log | Yes | Yes |
| Edit the questions | No | Yes |
| Start and analyze runs | No | Yes |
| Add manual answers from the web apps | No | Yes |
| Hand-check answers for accuracy | No | Yes |

The admin signs in at `/admin` with the admin password (set as `ADMIN_SECRET`; it's never shown anywhere). Everyone else sees everything read-only.

## Free-only design

I decided this project would never pay for an AI model, so it can run every week forever at $0.

| What I chose | Why | The trade-off |
|---|---|---|
| Only free models (free OpenRouter models, Gemini's free tier, Groq's free plan) | Zero cost. The runner refuses any model not marked free, and stops if a provider ever reports a cost. | These aren't the exact chatbots most people use. |
| No web search | Web search costs money. | Answers reflect what the models learned, not today's web. |
| A few answers copied by hand from the free ChatGPT, Claude and DeepSeek apps | They have no free API. | It's a small sample: 3 prompts in each app. It's kept separate. |
| A daily request limit for each model, set below the free limit | Never go over the free tier. | A big run can pause and finish the next day. |
| A length limit tuned per model | Avoid answers being cut off while staying free. | A few answers still stop early. They're marked and counted. |

## Tech stack

| Tool | What it does here |
|---|---|
| Next.js 16 + TypeScript | The website and the server code |
| Tailwind CSS + shadcn/ui | Styling and UI components (strict black and white) |
| Recharts | Charts |
| Motion + free Aceternity UI components | The /actions page: floating navbar, bento grid, drifting answer excerpts (all patched to black and white, still with reduced motion) |
| Supabase (Postgres) | Stores questions, answers, brands and results. Visitors can only read. |
| Zod | Checks every form and write before it reaches the database |
| OpenRouter, Gemini, Groq | Free AI models that answer the questions and label brands |
| Node test runner | Unit tests on hand-made sample answers |
| Vercel | Hosting, at radar.aryaaa.in |
| Claude Code | Built the whole thing from written prompts |

## Run it yourself

1. **Install** Node 22 or newer, then run `npm install`.
2. **Create a free Supabase project** at [supabase.com](https://supabase.com).
3. **Get 3 free API keys:**
   - OpenRouter: create a key at openrouter.ai. No credits needed for free models.
   - Gemini: create a key in Google AI Studio and leave billing **off**.
   - Groq: create a key at console.groq.com on the free plan, with no payment method.
4. **Add your settings:** `cp .env.example .env.local`, then fill in these variables: `DATA_SOURCE` (set it to `supabase`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `SERPER_API_KEY` (Radar Actions searches; free signup credits at serper.dev, no card), `YOUTUBE_API_KEY` (Content Engine; free YouTube Data API v3 key from Google Cloud, no billing), and optionally `APP_URL`.
5. **Set up the database:** in the Supabase SQL Editor, run the files in `supabase/migrations/` in order, `0001_init.sql` through `0008_community_radar.sql`.
6. **Add the questions, models and brands:** `npm run db:seed`
7. **Start the site:** `npm run dev`, then open http://localhost:3000. Without `DATA_SOURCE=supabase` it shows demo data.
8. **Collect and analyze answers:** `npm run radar:run -- --dry-run` (a small test), then `npm run radar:run`, then `npm run radar:analyze -- --run <runId>`.

Other useful commands: `npm test`, `npm run lint`, `npm run findings:check` (makes sure the findings text has no typed numbers), `npm run readme:results` (refreshes the key results above), and `npm run radar:weekly` (the whole run → analyze → insights pipeline in one go).

## Radar Actions

Radar measures AeroLeads' AI visibility. Actions improves it. AI answers repeat what the web says, so each tool fixes one reason AI models skip AeroLeads. Each tool makes a list and drafts for a person to approve; nothing is sent or posted automatically. All of it runs for $0.

| Tool | What it does, in plain words | Live |
|---|---|---|
| **Index health** | Reads aeroleads.com the way a crawler does: robots.txt, sitemaps and a sample of up to 300 pages. Shows which pages crawlers can't read and why (for example a Cloudflare bot challenge), and what robots.txt tells each AI crawler. | [/actions/index-health](https://radar.aryaaa.in/actions/index-health) |
| **Mention gaps** | Searches Google (US) for buyer questions, reads the pages that list Apollo, Lusha, ZoomInfo and others, and finds the ones that leave out AeroLeads. Independent sites come first, then other tool companies' blogs. Drafts a short pitch for each top page from facts on aeroleads.com. | [/actions/mention-gaps](https://radar.aryaaa.in/actions/mention-gaps) |
| **Community** | Finds recent Reddit and Quora threads where people ask which email finder to use, from Google's results only (it never opens Reddit or Quora). Drafts a helpful reply for each, always ending with "Disclosure: I work at AeroLeads." | [/actions/community](https://radar.aryaaa.in/actions/community) |
| **Content** | Every day, reads what US buyers ask and watch: Google's "People also ask" and related searches, recent YouTube videos (official YouTube Data API), the Community threads and the radar's gap questions. Groups them into topics, scores each one (how many sources, how often, how recent, competitors named, AeroLeads missing), and drafts a LinkedIn post, a YouTube short, a blog outline and a Reddit answer for the 5 best. Admins approve, edit, schedule and publish them by hand, then enter views, clicks and signups; topic kinds and formats that do better get a higher weight in the next run. | [/actions/content](https://radar.aryaaa.in/actions/content) |
| **Growth plan** | The founder's marketing list in 7 groups, triaged (do now, later, skip) in his sheet's columns, with the live numbers from the four tools and a 30-day plan. | [/actions/growth-plan](https://radar.aryaaa.in/actions/growth-plan) |

Start at [/actions](https://radar.aryaaa.in/actions), a one-page tour: AeroLeads' share of AI recommendations, real lines from AI answers that recommend competitors, the 4 tools with their live numbers, today's 5 best content ideas, and how it works. Visitors see results, topics and scores. Authors, contact links, drafts, the content calendar, post results and run logs are shown only to admins.

| | |
|---|---|
| ![Radar actions](docs/screenshots/actions-light.png) | ![Growth plan](docs/screenshots/growth-plan-light.png) |
| ![Mention gaps](docs/screenshots/mention-gaps-light.png) | ![Community](docs/screenshots/community-light.png) |
| ![Index health](docs/screenshots/index-health-light.png) | ![Community, dark](docs/screenshots/community-dark.png) |

## Radar Actions: how to run it

Four tools under `/actions` turn the radar's findings into work a person can review. Each one runs from the command line or from a **Run** button that only admins see (sign in at `/admin`). Nothing is posted or sent: the tools make lists and drafts.

| Tool | Page | Command | What it uses | Free limits per run |
|---|---|---|---|---|
| Index health | `/actions/index-health` | `npm run actions:index-audit` (`-- --sample 50`, `-- --no-db`) | aeroleads.com robots.txt, sitemaps, up to 300 pages | 1 request per second |
| Mention gaps | `/actions/mention-gaps` | `npm run actions:mention-gaps` (`-- --rerank`, `-- --upload`) | Serper (Google, US), up to 100 result pages, free models | 20 searches, about 20 model calls |
| Community | `/actions/community` | `npm run actions:community` (`-- --upload`, `-- --redraft`, `-- --resolve-links`) | Serper results for reddit.com and quora.com (pages never fetched), free models | 15 searches, about 20 model calls |
| Content | `/actions/content` | `npm run actions:content` (`-- --upload`, `-- --redraft`, `-- --regroup`) | Serper (Google, US: People also ask + related searches), YouTube Data API, Community threads, radar gap questions, free models | 12 Google searches, 6 YouTube searches (about 610 of 10,000 free daily units), 20 to 40 model calls |

1. Run the migrations up to `0009_content_engine.sql` and set `SERPER_API_KEY` (and `YOUTUBE_API_KEY` for Content).
2. Run a command above. Each one prints a step-by-step log, saves it with the run, and writes a public snapshot to `content/<tool>/latest.json`. Admin-only data (authors, contact links, drafts) goes to the git-ignored `.private/` folder, and to Supabase tables that visitors can't read.
3. If Supabase wasn't ready, store the last local run later with `-- --upload` (no new searches or model calls).
4. Open the page. Visitors see results and counts; admins also see drafts, contacts, the run log and the Run button.

When something goes wrong, the tools stop with a plain message instead of working around it:
- **A page is blocked** (robots.txt, a bot challenge, an error): it's recorded with the reason and skipped, never retried with another user agent.
- **A request times out** (20 s): it's recorded as an error.
- **Out of Serper credits or rate limited:** the run stops and says so. There is no paid fallback.
- **The free models' daily limits are used up:** the remaining drafts are marked "skipped". The Run button resumes an unfinished run where it stopped.
- **A migration is missing:** the page shows the committed snapshot, and the command says which migration to run.
- **YouTube's free daily quota is used up:** the Content run continues with the videos it already has and says so in the log.

**Daily content ideas (optional).** `.github/workflows/content-daily.yml` runs the Content Engine every day at 11:00 UTC (6 am US Eastern) and saves to Supabase for review. It's off until you set the repository variable `CONTENT_DAILY` to `true`, and needs the secrets `SERPER_API_KEY` and `YOUTUBE_API_KEY` next to the radar's. Serper's free credits are a one-time 2,500 searches, so a daily run (12 searches) lasts about 6 months; weekly is the cheaper choice. You can also start it by hand from the Actions tab.

## Limitations and what I'd do next

**Limitations**
- Each question is asked once per model per run. AI answers change from one try to the next.
- Free API models aren't the same as the ChatGPT or Claude apps people use, and they don't search the web.
- The manual sample is small (3 prompts in each app), so it's only a sanity check.
- I wrote the questions myself, so they may not match every real buyer.

**What I'd do next**
- Ask each question several times to measure how much answers vary.
- Run it automatically every week (the `npm run radar:weekly` pipeline is ready; it just needs a scheduler).
- Add tagged links to AeroLeads pages so AI visibility can be tied to visits and signups.
- Start tracking the new competitors that keep showing up.
- Compare with chatbots that have web search turned on.

## Built with Claude Code

I built this whole project by giving Claude Code a series of written prompts, checking the plan each time, and testing the result in the browser. Every prompt is published in order on the [build log](https://radar.aryaaa.in/build-log) (source: [PROMPTS.md](PROMPTS.md)).
