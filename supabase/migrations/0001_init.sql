-- AI Visibility Radar: initial schema.
-- Run once in the Supabase SQL Editor. Safe to re-run: every statement is idempotent.
--
-- Access model: Row Level Security is on for every table. Anyone may read
-- (the public report shows this data). There are no insert/update/delete
-- policies, so writes are only possible with the service role key, which the
-- Next.js server uses and the browser never sees.

-- ---------------------------------------------------------------------------
-- prompts: the buyer questions asked to every model on each run.
-- ---------------------------------------------------------------------------
create table if not exists public.prompts (
  id          uuid primary key default gen_random_uuid(),
  text        text not null,
  category    text not null check (category in ('discovery', 'comparison', 'alternative', 'how-to')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  -- The seed upserts on text, and the prompt bank rejects duplicates.
  constraint prompts_text_key unique (text),
  constraint prompts_text_length check (char_length(text) between 12 and 500)
);
comment on table public.prompts is 'Buyer-intent questions asked to every active model on each run.';
comment on column public.prompts.category is 'discovery | comparison | alternative | how-to';
comment on column public.prompts.active is 'Inactive prompts are kept for history but skipped in new runs.';

-- ---------------------------------------------------------------------------
-- models: the AI models queried through OpenRouter.
-- ---------------------------------------------------------------------------
create table if not exists public.models (
  id              uuid primary key default gen_random_uuid(),
  openrouter_id   text not null unique,
  display_name    text not null,
  has_web_search  boolean not null default false,
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);
comment on table public.models is 'AI models queried through OpenRouter. openrouter_id is the model slug, e.g. anthropic/claude-sonnet-5.5.';
comment on column public.models.has_web_search is 'True when answers can cite live web pages (native search or OpenRouter web plugin).';

-- ---------------------------------------------------------------------------
-- runs: one execution of every active prompt against every active model.
-- ---------------------------------------------------------------------------
create table if not exists public.runs (
  id             uuid primary key default gen_random_uuid(),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  cost_estimate  numeric(10, 4) not null default 0,
  error          text
);
comment on table public.runs is 'One batch: every active prompt asked to every active model.';
comment on column public.runs.cost_estimate is 'Estimated OpenRouter cost in USD.';
comment on column public.runs.error is 'Failure reason when status = failed.';

-- ---------------------------------------------------------------------------
-- responses: one model's raw answer to one prompt within a run.
-- ---------------------------------------------------------------------------
create table if not exists public.responses (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references public.runs (id) on delete cascade,
  -- Nullable so deleting a prompt keeps past answers in their runs.
  prompt_id   uuid references public.prompts (id) on delete set null,
  -- Restrict: deactivate models instead of deleting them.
  model_id    uuid not null references public.models (id) on delete restrict,
  raw_text    text not null,
  cited_urls  jsonb not null default '[]'::jsonb check (jsonb_typeof(cited_urls) = 'array'),
  latency_ms  integer check (latency_ms >= 0),
  created_at  timestamptz not null default now(),
  constraint responses_run_prompt_model_key unique (run_id, prompt_id, model_id)
);
comment on table public.responses is 'The raw answer one model gave to one prompt in one run.';
comment on column public.responses.cited_urls is 'JSON array of URLs the model cited (web-search models only).';
comment on column public.responses.prompt_id is 'Null when the prompt was later deleted; the answer stays with its run.';

-- ---------------------------------------------------------------------------
-- mentions: brands extracted from a response, with rank and tone.
-- ---------------------------------------------------------------------------
create table if not exists public.mentions (
  id           uuid primary key default gen_random_uuid(),
  response_id  uuid not null references public.responses (id) on delete cascade,
  brand        text not null,
  position     integer not null check (position > 0),
  sentiment    text not null check (sentiment in ('positive', 'neutral', 'negative')),
  verified     boolean not null default false
);
comment on table public.mentions is 'A brand recommended in a response. Metrics (share of voice, gaps) are computed in the app from these rows.';
comment on column public.mentions.position is '1-based rank of the brand within the answer.';
comment on column public.mentions.verified is 'True when a second, independent extraction pass confirmed the mention.';

-- ---------------------------------------------------------------------------
-- Indexes: every foreign key, plus brand lookups.
-- ---------------------------------------------------------------------------
create index if not exists responses_run_id_idx on public.responses (run_id);
create index if not exists responses_prompt_id_idx on public.responses (prompt_id);
create index if not exists responses_model_id_idx on public.responses (model_id);
create index if not exists mentions_response_id_idx on public.mentions (response_id);
create index if not exists mentions_brand_idx on public.mentions (brand);

-- ---------------------------------------------------------------------------
-- Row Level Security: public read, no write policies.
-- ---------------------------------------------------------------------------
alter table public.prompts   enable row level security;
alter table public.models    enable row level security;
alter table public.runs      enable row level security;
alter table public.responses enable row level security;
alter table public.mentions  enable row level security;

drop policy if exists "Public read" on public.prompts;
create policy "Public read" on public.prompts for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.models;
create policy "Public read" on public.models for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.runs;
create policy "Public read" on public.runs for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.responses;
create policy "Public read" on public.responses for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.mentions;
create policy "Public read" on public.mentions for select to anon, authenticated using (true);

-- Table privileges for the Data API roles. RLS still applies to anon/authenticated;
-- service_role bypasses RLS and is used only on the server.
grant select on public.prompts, public.models, public.runs, public.responses, public.mentions to anon, authenticated;
grant all on public.prompts, public.models, public.runs, public.responses, public.mentions to service_role;
