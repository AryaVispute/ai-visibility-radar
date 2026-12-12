-- AI Visibility Radar: answer analysis (mentions), discovered brands, reviews,
-- insights and a log of model calls for daily limits.
-- Run once in the Supabase SQL Editor after 0003_truncation.sql. Safe to re-run.
-- RLS: public read on every table, no write policies (server writes only).

/* ------------------------------------------------------------------ */
/* brands: tracked brands and their aliases                             */
/* ------------------------------------------------------------------ */

create table if not exists public.brands (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  aliases     text[] not null default '{}',
  domains     text[] not null default '{}',
  is_tracked  boolean not null default true,
  is_target   boolean not null default false,
  created_at  timestamptz not null default now()
);

comment on table  public.brands            is 'Brands we look for in answers. Exactly one is the target (AeroLeads).';
comment on column public.brands.aliases    is 'Spellings matched case-insensitively at word boundaries, e.g. Snov.io / Snovio / Snov.';
comment on column public.brands.domains    is 'The brand''s own domains. A brand word inside a link to its own domain is not counted as a mention.';
comment on column public.brands.is_target  is 'True only for AeroLeads, the brand this project measures.';

-- Only one target brand.
create unique index if not exists brands_one_target_idx on public.brands (is_target) where is_target;

insert into public.brands (name, aliases, domains, is_target) values
  ('AeroLeads',   '{AeroLeads,"Aero Leads",AeroLeads.com}',      '{aeroleads.com}',  true),
  ('Apollo',      '{Apollo,Apollo.io,Apolloio}',                 '{apollo.io}',      false),
  ('Hunter',      '{Hunter,Hunter.io,Hunterio}',                 '{hunter.io}',      false),
  ('Lusha',       '{Lusha,Lusha.com}',                           '{lusha.com}',      false),
  ('Snov.io',     '{Snov.io,Snovio,Snov}',                       '{snov.io}',        false),
  ('RocketReach', '{RocketReach,"Rocket Reach",RocketReach.co}', '{rocketreach.co}', false),
  ('Kaspr',       '{Kaspr,Kaspr.io}',                            '{kaspr.io}',       false),
  ('ZoomInfo',    '{ZoomInfo,"Zoom Info",ZoomInfo.com}',         '{zoominfo.com}',   false)
on conflict (name) do nothing;

/* ------------------------------------------------------------------ */
/* mentions: how each brand appeared                                    */
/* ------------------------------------------------------------------ */

alter table public.mentions add column if not exists mention_type text not null default 'mentioned';
alter table public.mentions add column if not exists evidence     text;
alter table public.mentions add column if not exists char_index   integer;
alter table public.mentions add column if not exists method       text not null default 'rule';
alter table public.mentions add column if not exists brand_id     uuid references public.brands (id) on delete set null;

alter table public.mentions drop constraint if exists mentions_type_check;
alter table public.mentions add constraint mentions_type_check check (mention_type in ('recommended', 'mentioned', 'warned_against'));
alter table public.mentions drop constraint if exists mentions_method_check;
alter table public.mentions add constraint mentions_method_check check (method in ('rule', 'llm'));
alter table public.mentions drop constraint if exists mentions_char_index_check;
alter table public.mentions add constraint mentions_char_index_check check (char_index is null or char_index >= 0);

-- One row per brand per answer, so re-analysis replaces rather than duplicates.
create unique index if not exists mentions_response_brand_key on public.mentions (response_id, brand);
create index if not exists mentions_brand_id_idx on public.mentions (brand_id);

comment on column public.mentions.mention_type is 'recommended: suggested as a tool to use. mentioned: named without a recommendation. warned_against: named as one to avoid.';
comment on column public.mentions.evidence     is 'The sentence where the brand first appears.';
comment on column public.mentions.char_index   is 'Character offset of the brand''s first occurrence in the answer.';
comment on column public.mentions.method       is 'How the brand was detected. rule: alias matching (always, so the model can''t invent brands). Classification comes from a free model and is verified.';
comment on column public.mentions.verified     is 'True when the free model''s classification passed verification; false means the default (mentioned, neutral) was kept.';

/* ------------------------------------------------------------------ */
/* responses: analysis progress                                         */
/* ------------------------------------------------------------------ */

alter table public.responses add column if not exists analyzed_at     timestamptz;
alter table public.responses add column if not exists analysis_status text not null default 'pending';

alter table public.responses drop constraint if exists responses_analysis_status_check;
alter table public.responses add constraint responses_analysis_status_check check (analysis_status in ('pending', 'done', 'error'));
create index if not exists responses_analysis_idx on public.responses (run_id, analysis_status);

comment on column public.responses.analysis_status is 'pending: not analyzed yet (or waiting for tomorrow''s free limits). done: mentions extracted. error: classification failed; retried on the next analysis.';

/* ------------------------------------------------------------------ */
/* discovered_brands: tools models recommend that we don't track        */
/* ------------------------------------------------------------------ */

create table if not exists public.discovered_brands (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null,
  name_key                text not null unique,
  first_seen_response_id  uuid references public.responses (id) on delete set null,
  count                   integer not null default 0 check (count >= 0),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- Which answers named each discovered brand, so counts stay right when answers are re-analyzed.
create table if not exists public.discovered_brand_mentions (
  id                   uuid primary key default gen_random_uuid(),
  discovered_brand_id  uuid not null references public.discovered_brands (id) on delete cascade,
  response_id          uuid not null references public.responses (id) on delete cascade,
  created_at           timestamptz not null default now(),
  constraint discovered_brand_mentions_key unique (discovered_brand_id, response_id)
);

create index if not exists discovered_brands_first_seen_idx on public.discovered_brands (first_seen_response_id);
create index if not exists discovered_brand_mentions_response_idx on public.discovered_brand_mentions (response_id);

comment on table  public.discovered_brands          is 'Tools the models recommended that we don''t track, e.g. SalesQL, Prospeo, Findymail. Each name was verified to appear in the answer text.';
comment on column public.discovered_brands.name_key is 'Lowercased name used to merge spellings.';
comment on column public.discovered_brands.count    is 'Number of answers that named it (recomputed from discovered_brand_mentions).';
comment on table  public.discovered_brand_mentions  is 'One row per answer that named a discovered brand.';

/* ------------------------------------------------------------------ */
/* reviews: hand checks of extraction accuracy                          */
/* ------------------------------------------------------------------ */

create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  response_id  uuid not null references public.responses (id) on delete cascade,
  mention_id   uuid references public.mentions (id) on delete cascade,
  brand        text,
  verdict      text not null check (verdict in ('correct', 'wrong', 'wrong_type', 'missed')),
  note         text check (note is null or char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  -- A verdict on an extracted mention names the mention; a missed brand names the brand.
  constraint reviews_target_check check ((verdict = 'missed') = (mention_id is null) and (verdict <> 'missed' or brand is not null))
);

create unique index if not exists reviews_mention_key on public.reviews (mention_id) where mention_id is not null;
create unique index if not exists reviews_missed_key  on public.reviews (response_id, brand) where verdict = 'missed';
create index if not exists reviews_response_idx on public.reviews (response_id);

comment on table  public.reviews         is 'Admin hand checks. correct: right brand and type. wrong_type: real mention, wrong classification. wrong: not a real mention. missed: a tracked brand the extraction didn''t find.';

/* ------------------------------------------------------------------ */
/* insights: what to do next, with evidence                             */
/* ------------------------------------------------------------------ */

create table if not exists public.insights (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references public.runs (id) on delete cascade,
  kind        text not null check (kind in ('gap_action', 'outreach_target', 'content_idea', 'new_competitor')),
  title       text not null,
  body        text not null,
  priority    integer not null default 3 check (priority between 1 and 5),
  evidence    jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  source      text not null default 'rule' check (source in ('rule', 'llm')),
  created_at  timestamptz not null default now()
);

create index if not exists insights_run_idx on public.insights (run_id, kind, priority);

comment on table  public.insights          is 'Generated after analysis. rule: computed from the data. llm: suggested by a free model, with every referenced prompt and answer id verified.';
comment on column public.insights.priority is '1 is most urgent.';
comment on column public.insights.evidence is '{ prompt_ids, response_ids, urls, queries }. outreach_target queries are Google searches to try, not sites that were found.';

/* ------------------------------------------------------------------ */
/* model_calls: non-answer calls, counted against daily free limits     */
/* ------------------------------------------------------------------ */

create table if not exists public.model_calls (
  id          uuid primary key default gen_random_uuid(),
  model_id    uuid not null references public.models (id) on delete restrict,
  run_id      uuid references public.runs (id) on delete set null,
  purpose     text not null check (purpose in ('answer', 'classify', 'insight')),
  status      text not null check (status in ('ok', 'error')),
  tokens_in   integer check (tokens_in is null or tokens_in >= 0),
  tokens_out  integer check (tokens_out is null or tokens_out >= 0),
  created_at  timestamptz not null default now()
);

create index if not exists model_calls_model_created_idx on public.model_calls (model_id, created_at);
create index if not exists model_calls_run_idx on public.model_calls (run_id);

comment on table public.model_calls is 'Every classification and insight request to a model. Answers are counted from responses. Both count toward models.daily_limit.';

/* ------------------------------------------------------------------ */
/* RLS and grants for the new tables                                    */
/* ------------------------------------------------------------------ */

alter table public.brands                    enable row level security;
alter table public.discovered_brands         enable row level security;
alter table public.discovered_brand_mentions enable row level security;
alter table public.reviews                   enable row level security;
alter table public.insights                  enable row level security;
alter table public.model_calls               enable row level security;

drop policy if exists "Public read" on public.brands;
create policy "Public read" on public.brands for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.discovered_brands;
create policy "Public read" on public.discovered_brands for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.discovered_brand_mentions;
create policy "Public read" on public.discovered_brand_mentions for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.reviews;
create policy "Public read" on public.reviews for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.insights;
create policy "Public read" on public.insights for select to anon, authenticated using (true);
drop policy if exists "Public read" on public.model_calls;
create policy "Public read" on public.model_calls for select to anon, authenticated using (true);

grant select on public.brands, public.discovered_brands, public.discovered_brand_mentions, public.reviews, public.insights, public.model_calls to anon, authenticated;
grant all    on public.brands, public.discovered_brands, public.discovered_brand_mentions, public.reviews, public.insights, public.model_calls to service_role;
