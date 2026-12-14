-- Radar Actions, module 1: Index Health Audit (outside-in check of aeroleads.com).
-- Run once in the Supabase SQL Editor after 0005_pilot_runs.sql. Safe to re-run.
-- RLS: public read on both tables, no write policies (server writes only, service role).

/* ------------------------------------------------------------------ */
/* index_audits: one audit of a site's sitemap                          */
/* ------------------------------------------------------------------ */

create table if not exists public.index_audits (
  id             uuid primary key default gen_random_uuid(),
  site           text not null,
  sitemap_url    text not null,
  user_agent     text not null,
  status         text not null default 'checking',
  source         text not null default 'cli',
  sample_target  integer not null default 300,
  robots         jsonb not null default '{}'::jsonb,
  sections       jsonb not null default '[]'::jsonb,
  summary        jsonb,
  error          text,
  lease_until    timestamptz,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  constraint index_audits_status_check check (status in ('checking', 'done', 'error')),
  constraint index_audits_source_check check (source in ('cli', 'admin')),
  constraint index_audits_sample_check check (sample_target between 1 and 300)
);

create index if not exists index_audits_started_idx on public.index_audits (started_at desc);

comment on table  public.index_audits             is 'Outside-in index health audits. Without Search Console we can''t see Google''s real index; these are the signals a crawler sees.';
comment on column public.index_audits.robots      is 'robots.txt summary: fetched, status, crawl delay and rule count for our user agent, Sitemap lines.';
comment on column public.index_audits.sections    is 'Per sitemap section: files listed / read, URLs in files read, estimate, URLs stored, robots-blocked, sampled.';
comment on column public.index_audits.summary     is 'Issue counts written when the audit finishes (the page recomputes them from index_audit_urls).';
comment on column public.index_audits.lease_until is 'Set while a request is checking pages, so two requests never crawl at once.';

/* ------------------------------------------------------------------ */
/* index_audit_urls: the stored URL pool and, for sampled URLs, checks  */
/* ------------------------------------------------------------------ */

create table if not exists public.index_audit_urls (
  id                uuid primary key default gen_random_uuid(),
  audit_id          uuid not null references public.index_audits (id) on delete cascade,
  url               text not null,
  section           text not null,
  sitemap_file      text not null,
  lastmod           text,
  robots_allowed    boolean not null default true,
  sample_rank       integer,
  check_status      text,
  http_status       integer,
  redirect_chain    jsonb not null default '[]'::jsonb,
  final_url         text,
  response_ms       integer,
  x_robots_tag      text,
  meta_robots       text,
  noindex           boolean not null default false,
  canonical         text,
  canonical_kind    text,
  title             text,
  meta_description  text,
  h1                text,
  h1_count          integer,
  word_count        integer,
  internal_links    integer,
  fingerprint       integer[],
  issues            text[] not null default '{}',
  similar_url       text,
  similarity        real,
  error             text,
  checked_at        timestamptz,
  constraint index_audit_urls_audit_url_key unique (audit_id, url),
  constraint index_audit_urls_status_check check (check_status is null or check_status in ('pending', 'done', 'error', 'challenged', 'blocked_robots')),
  constraint index_audit_urls_canonical_check check (canonical_kind is null or canonical_kind in ('self', 'other', 'missing')),
  constraint index_audit_urls_sampled_check check ((sample_rank is null) = (check_status is null))
);

create index if not exists index_audit_urls_sample_idx on public.index_audit_urls (audit_id, sample_rank) where sample_rank is not null;
create index if not exists index_audit_urls_pending_idx on public.index_audit_urls (audit_id, check_status) where check_status = 'pending';

comment on table  public.index_audit_urls              is 'Every URL kept from the sitemap files read (capped per section), with its section. Sampled URLs (sample_rank set) carry the check results.';
comment on column public.index_audit_urls.sample_rank  is 'Position in the deterministic sample (null = in the pool, not checked).';
comment on column public.index_audit_urls.check_status is 'pending | done | error | challenged (bot challenge, page not visible) | blocked_robots (not fetched).';
comment on column public.index_audit_urls.fingerprint  is 'MinHash of the main text (5-word shingles), for near-duplicate detection within a section.';
comment on column public.index_audit_urls.issues       is 'Issue codes from lib/actions/index-audit/issues.ts, set when the audit finishes.';

/* ------------------------------------------------------------------ */
/* RLS: anyone may read; no write policies                              */
/* ------------------------------------------------------------------ */

alter table public.index_audits     enable row level security;
alter table public.index_audit_urls enable row level security;

drop policy if exists "Public read" on public.index_audits;
create policy "Public read" on public.index_audits for select to anon, authenticated using (true);

drop policy if exists "Public read" on public.index_audit_urls;
create policy "Public read" on public.index_audit_urls for select to anon, authenticated using (true);
