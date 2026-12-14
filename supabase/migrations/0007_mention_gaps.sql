-- Radar Actions, module 2: Mention Gap Finder.
-- Run once in the Supabase SQL Editor after 0006_index_audit.sql. Safe to re-run.
-- RLS: runs and pages are public read (pages and counts only). Author names,
-- contact links and pitch drafts live in mention_gap_contacts, which has RLS on
-- and NO read policy: only the server (service role) reads it, for admins.

/* ------------------------------------------------------------------ */
/* mention_gap_runs                                                     */
/* ------------------------------------------------------------------ */

create table if not exists public.mention_gap_runs (
  id               uuid primary key default gen_random_uuid(),
  status           text not null default 'searching',
  source           text not null default 'cli',
  search_provider  text not null default 'serper',
  keywords         jsonb not null default '[]'::jsonb,
  queries_used     integer not null default 0,
  results_seen     integer not null default 0,
  excluded         jsonb not null default '[]'::jsonb,
  facts            jsonb not null default '[]'::jsonb,
  user_agent       text not null,
  error            text,
  lease_until      timestamptz,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  constraint mention_gap_runs_status_check check (status in ('searching', 'fetching', 'pitching', 'done', 'error')),
  constraint mention_gap_runs_source_check check (source in ('cli', 'admin')),
  constraint mention_gap_runs_queries_check check (queries_used between 0 and 20)
);

create index if not exists mention_gap_runs_started_idx on public.mention_gap_runs (started_at desc);

comment on table  public.mention_gap_runs          is 'Mention Gap Finder runs: US Google results (Serper) for buyer keywords, checked for competitors without AeroLeads.';
comment on column public.mention_gap_runs.keywords is 'Keywords searched: {text, source: fixed | gap}.';
comment on column public.mention_gap_runs.excluded is 'Results not fetched, with the reason (vendor site, community, cap).';
comment on column public.mention_gap_runs.facts    is 'AeroLeads facts quoted from aeroleads.com pages fetched in this run; pitches may use only these.';

/* ------------------------------------------------------------------ */
/* mention_gap_pages: public facts about each result page               */
/* ------------------------------------------------------------------ */

create table if not exists public.mention_gap_pages (
  id                 uuid primary key default gen_random_uuid(),
  run_id             uuid not null references public.mention_gap_runs (id) on delete cascade,
  url                text not null,
  host               text not null,
  search_title       text not null default '',
  keywords           text[] not null default '{}',
  best_position      integer not null,
  fetch_status       text not null default 'pending',
  http_status        integer,
  final_url          text,
  title              text,
  page_type          text,
  word_count         integer,
  competitors        text[] not null default '{}',
  aeroleads_present  boolean not null default false,
  vendor_blog        boolean not null default false,
  score              integer,
  rank               integer,
  error              text,
  constraint mention_gap_pages_run_url_key unique (run_id, url),
  constraint mention_gap_pages_status_check check (fetch_status in ('pending', 'ok', 'blocked_robots', 'challenged', 'http_error', 'error', 'not_html')),
  constraint mention_gap_pages_type_check check (page_type is null or page_type in ('listicle', 'comparison', 'review', 'directory', 'other')),
  constraint mention_gap_pages_rank_check check (rank is null or rank between 1 and 20)
);

create index if not exists mention_gap_pages_run_idx on public.mention_gap_pages (run_id, rank);

comment on column public.mention_gap_pages.competitors is 'Tracked competitors on the page: exact brand casing in the text, or a link to their own site.';
comment on column public.mention_gap_pages.vendor_blog is 'Heuristic: the site is a sales-tool company listing its own product in the article.';
comment on column public.mention_gap_pages.score       is 'Opportunity score 0-100 (competitors, search position, page type); null when AeroLeads is present or no competitor is.';

/* ------------------------------------------------------------------ */
/* mention_gap_contacts: admin only                                     */
/* ------------------------------------------------------------------ */

create table if not exists public.mention_gap_contacts (
  id                uuid primary key default gen_random_uuid(),
  run_id            uuid not null references public.mention_gap_runs (id) on delete cascade,
  url               text not null,
  author            text,
  author_source     text,
  contact_url       text,
  write_for_us_url  text,
  pitch_subject     text,
  pitch_body        text,
  pitch_fact_ids    text[] not null default '{}',
  pitch_model       text,
  pitch_status      text not null default 'none',
  pitch_note        text,
  constraint mention_gap_contacts_run_url_key unique (run_id, url),
  constraint mention_gap_contacts_pitch_check check (pitch_status in ('none', 'ok', 'rejected', 'skipped'))
);

comment on table public.mention_gap_contacts is 'Admin only. Author names and contact links exactly as published on the page (never guessed), and pitch drafts for a person to review. Never sent automatically.';

/* ------------------------------------------------------------------ */
/* RLS                                                                  */
/* ------------------------------------------------------------------ */

alter table public.mention_gap_runs     enable row level security;
alter table public.mention_gap_pages    enable row level security;
alter table public.mention_gap_contacts enable row level security;

drop policy if exists "Public read" on public.mention_gap_runs;
create policy "Public read" on public.mention_gap_runs for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.mention_gap_pages;
create policy "Public read" on public.mention_gap_pages for select to anon, authenticated using (true);

-- No policy on mention_gap_contacts on purpose, and no table grants for the public roles.
revoke all on public.mention_gap_contacts from anon, authenticated;
