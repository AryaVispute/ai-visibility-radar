-- Radar Actions, module 4: Content Engine.
-- Run once in the Supabase SQL Editor after 0008_community_radar.sql. Safe to re-run.
-- RLS: runs, signals and topics are public read (search results, video titles and
-- scores). Drafts, the calendar and results live in content_drafts, which has RLS on
-- and NO read policy: only the server (service role) reads it, for admins.

/* ------------------------------------------------------------------ */
/* content_runs                                                         */
/* ------------------------------------------------------------------ */

create table if not exists public.content_runs (
  id                uuid primary key default gen_random_uuid(),
  status            text not null default 'searching',
  source            text not null default 'cli',
  keywords          jsonb not null default '[]'::jsonb,
  google_searches   integer not null default 0,
  youtube_searches  integer not null default 0,
  signals_seen      integer not null default 0,
  weights           jsonb not null default '{}'::jsonb,
  facts             jsonb not null default '[]'::jsonb,
  facts_from        text,
  log               jsonb not null default '[]'::jsonb,
  error             text,
  lease_until       timestamptz,
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  constraint content_runs_status_check check (status in ('searching', 'drafting', 'done', 'error')),
  constraint content_runs_source_check check (source in ('cli', 'admin', 'schedule')),
  constraint content_runs_google_check check (google_searches between 0 and 12),
  constraint content_runs_youtube_check check (youtube_searches between 0 and 6)
);

create index if not exists content_runs_started_idx on public.content_runs (started_at desc);

comment on table  public.content_runs         is 'Content Engine runs: Google People also ask + related searches (Serper, US), YouTube Data API, Community threads and radar gap questions, grouped into topics.';
comment on column public.content_runs.weights is 'Learned weights used for this run: {kinds, formats, results}, each weight with its evidence (n, rates, reason).';
comment on column public.content_runs.facts   is 'AeroLeads facts reused from the latest Mention Gap run (quoted from aeroleads.com). Drafts may use only these.';

/* ------------------------------------------------------------------ */
/* content_signals: public                                              */
/* ------------------------------------------------------------------ */

create table if not exists public.content_signals (
  id            uuid primary key default gen_random_uuid(),
  run_id        uuid not null references public.content_runs (id) on delete cascade,
  source        text not null,
  text          text not null,
  url           text,
  keyword       text,
  published_at  date,
  metric        bigint,
  place         text,
  competitors   text[] not null default '{}',
  aeroleads     boolean not null default false,
  topic_key     text,
  constraint content_signals_source_check check (source in ('google_paa', 'google_related', 'youtube', 'community', 'radar_gap'))
);

create index if not exists content_signals_run_idx on public.content_signals (run_id, topic_key);

comment on column public.content_signals.metric is 'YouTube views or thread comments, when known.';
comment on column public.content_signals.place  is 'YouTube channel or Reddit community.';

/* ------------------------------------------------------------------ */
/* content_topics: public                                               */
/* ------------------------------------------------------------------ */

create table if not exists public.content_topics (
  id                 uuid primary key default gen_random_uuid(),
  run_id             uuid not null references public.content_runs (id) on delete cascade,
  key                text not null,
  kind               text not null,
  subject            text not null,
  label              text not null,
  signal_count       integer not null,
  sources            text[] not null default '{}',
  competitors        text[] not null default '{}',
  aeroleads_missing  boolean not null default true,
  newest             date,
  examples           jsonb not null default '[]'::jsonb,
  parts              jsonb not null default '{}'::jsonb,
  base               integer not null,
  weight             numeric(4, 2) not null default 1,
  score              integer not null,
  rank               integer,
  constraint content_topics_run_key unique (run_id, key),
  constraint content_topics_kind_check check (kind in ('alternative', 'comparison', 'best', 'free', 'pricing', 'accuracy', 'how_to', 'general')),
  constraint content_topics_rank_check check (rank is null or rank between 1 and 5)
);

create index if not exists content_topics_run_idx on public.content_topics (run_id, score desc);

comment on column public.content_topics.parts is 'Score parts: sources (≤30), volume (≤20), recency (≤20), competitors (≤15), aeroleadsMissing (15 or 0).';

/* ------------------------------------------------------------------ */
/* content_drafts: admin only (drafts, review, calendar, results)       */
/* ------------------------------------------------------------------ */

create table if not exists public.content_drafts (
  id              uuid primary key default gen_random_uuid(),
  run_id          uuid not null references public.content_runs (id) on delete cascade,
  topic_key       text not null,
  topic_kind      text not null,
  topic_label     text not null,
  format          text not null,
  fields          jsonb not null default '{}'::jsonb,
  fact_ids        text[] not null default '{}',
  quality         integer,
  quality_parts   jsonb,
  model           text,
  status          text not null default 'none',
  note            text,
  review          text not null default 'pending',
  edited          boolean not null default false,
  scheduled_for   date,
  published_at    date,
  published_url   text,
  views           integer,
  clicks          integer,
  signups         integer,
  updated_at      timestamptz not null default now(),
  constraint content_drafts_run_topic_format unique (run_id, topic_key, format),
  constraint content_drafts_format_check check (format in ('linkedin', 'youtube', 'blog', 'reddit')),
  constraint content_drafts_status_check check (status in ('none', 'ok', 'rejected', 'skipped')),
  constraint content_drafts_review_check check (review in ('pending', 'approved', 'rejected', 'published')),
  constraint content_drafts_quality_check check (quality is null or quality between 0 and 100),
  constraint content_drafts_results_check check (coalesce(views, 0) >= 0 and coalesce(clicks, 0) >= 0 and coalesce(signups, 0) >= 0)
);

create index if not exists content_drafts_review_idx on public.content_drafts (review, scheduled_for);

comment on table public.content_drafts is 'Admin only. Content drafts with human review, publish dates and results (views, clicks, signups). Never posted automatically.';

/* ------------------------------------------------------------------ */
/* RLS                                                                  */
/* ------------------------------------------------------------------ */

alter table public.content_runs    enable row level security;
alter table public.content_signals enable row level security;
alter table public.content_topics  enable row level security;
alter table public.content_drafts  enable row level security;

drop policy if exists "Public read" on public.content_runs;
create policy "Public read" on public.content_runs for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.content_signals;
create policy "Public read" on public.content_signals for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.content_topics;
create policy "Public read" on public.content_topics for select to anon, authenticated using (true);

-- No policy on content_drafts on purpose, and no table grants for the public roles.
revoke all on public.content_drafts from anon, authenticated;
