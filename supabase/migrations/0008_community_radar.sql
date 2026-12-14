-- Radar Actions, module 3: Community Radar, plus run logs and vendor reasons.
-- Run once in the Supabase SQL Editor after 0007_mention_gaps.sql. Safe to re-run.
-- RLS: runs and threads are public read (search results only). Reply drafts
-- live in community_drafts, which has RLS on and NO read policy: only the
-- server (service role) reads it, for admins.

/* ------------------------------------------------------------------ */
/* Run logs (all modules) and the vendor reason (module 2)              */
/* ------------------------------------------------------------------ */

alter table public.index_audits      add column if not exists log jsonb not null default '[]'::jsonb;
alter table public.mention_gap_runs  add column if not exists log jsonb not null default '[]'::jsonb;
alter table public.mention_gap_pages add column if not exists vendor_reason text;

alter table public.mention_gap_pages drop constraint if exists mention_gap_pages_vendor_reason_check;
alter table public.mention_gap_pages add constraint mention_gap_pages_vendor_reason_check
  check (vendor_reason is null or vendor_reason in ('known vendor', 'tool name', 'lists own product'));

comment on column public.index_audits.log               is 'What the audit did, one line per step (timestamps, counts, errors).';
comment on column public.mention_gap_runs.log           is 'What the run did, one line per step. No authors or contact details.';
comment on column public.mention_gap_pages.vendor_blog  is 'The site belongs to a sales or data tool company. Independent publishers rank first.';
comment on column public.mention_gap_pages.vendor_reason is 'Why: known vendor (hand-checked list), tool name (domain matches a tracked or discovered tool), lists own product (page heuristic).';

/* ------------------------------------------------------------------ */
/* community_runs                                                       */
/* ------------------------------------------------------------------ */

create table if not exists public.community_runs (
  id               uuid primary key default gen_random_uuid(),
  status           text not null default 'searching',
  source           text not null default 'cli',
  search_provider  text not null default 'serper',
  recency          text not null,
  queries          jsonb not null default '[]'::jsonb,
  queries_used     integer not null default 0,
  results_seen     integer not null default 0,
  excluded         jsonb not null default '[]'::jsonb,
  facts            jsonb not null default '[]'::jsonb,
  facts_from       text,
  log              jsonb not null default '[]'::jsonb,
  error            text,
  lease_until      timestamptz,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  constraint community_runs_status_check check (status in ('searching', 'drafting', 'done', 'error')),
  constraint community_runs_source_check check (source in ('cli', 'admin')),
  constraint community_runs_queries_check check (queries_used between 0 and 15)
);

create index if not exists community_runs_started_idx on public.community_runs (started_at desc);

comment on table  public.community_runs         is 'Community Radar runs: Google results (Serper, US) restricted to reddit.com and quora.com. Reddit and Quora pages are never fetched.';
comment on column public.community_runs.queries is 'Searches: {text, platform: reddit | quora}.';
comment on column public.community_runs.facts   is 'AeroLeads facts reused from the latest Mention Gap run (quoted from aeroleads.com). Drafts may use only these.';

/* ------------------------------------------------------------------ */
/* community_threads: public search-result facts                        */
/* ------------------------------------------------------------------ */

create table if not exists public.community_threads (
  id               uuid primary key default gen_random_uuid(),
  run_id           uuid not null references public.community_runs (id) on delete cascade,
  url              text not null,
  platform         text not null,
  community        text,
  title            text not null,
  snippet          text not null default '',
  posted_at        date,
  date_text        text,
  comments         integer,
  queries          text[] not null default '{}',
  best_position    integer not null,
  competitors      text[] not null default '{}',
  aeroleads_named  boolean not null default false,
  intent           text not null,
  score            integer not null default 0,
  rank             integer,
  constraint community_threads_run_url_key unique (run_id, url),
  constraint community_threads_platform_check check (platform in ('reddit', 'quora')),
  constraint community_threads_intent_check check (intent in ('recommendation', 'comparison', 'complaint', 'other')),
  constraint community_threads_rank_check check (rank is null or rank between 1 and 20)
);

create index if not exists community_threads_run_idx on public.community_threads (run_id, rank);

comment on column public.community_threads.snippet     is 'Google''s search snippet, as returned by the search API. The thread page itself is not fetched.';
comment on column public.community_threads.posted_at   is 'Date Google shows for the result, when it shows one.';
comment on column public.community_threads.comments    is 'Comment count Google shows for the result ("10+ comments" is stored as 10), when shown.';
comment on column public.community_threads.url         is 'Direct thread URL, or Google''s redirect link when Google returned only that. The tool never follows either.';
comment on column public.community_threads.competitors is 'Tracked competitors named in the title or snippet.';

/* ------------------------------------------------------------------ */
/* community_drafts: admin only                                         */
/* ------------------------------------------------------------------ */

create table if not exists public.community_drafts (
  id                  uuid primary key default gen_random_uuid(),
  run_id              uuid not null references public.community_runs (id) on delete cascade,
  url                 text not null,
  reply               text,
  fact_ids            text[] not null default '{}',
  mentions_aeroleads  boolean not null default false,
  model               text,
  status              text not null default 'none',
  note                text,
  constraint community_drafts_run_url_key unique (run_id, url),
  constraint community_drafts_status_check check (status in ('none', 'ok', 'rejected', 'skipped'))
);

comment on table public.community_drafts is 'Admin only. Reply drafts with a disclosure line, for a person to review and post by hand. Never posted automatically.';

/* ------------------------------------------------------------------ */
/* RLS                                                                  */
/* ------------------------------------------------------------------ */

alter table public.community_runs    enable row level security;
alter table public.community_threads enable row level security;
alter table public.community_drafts  enable row level security;

drop policy if exists "Public read" on public.community_runs;
create policy "Public read" on public.community_runs for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.community_threads;
create policy "Public read" on public.community_threads for select to anon, authenticated using (true);

-- No policy on community_drafts on purpose, and no table grants for the public roles.
revoke all on public.community_drafts from anon, authenticated;
