-- AI Visibility Radar: free-only multi-model runner.
-- Run once in the Supabase SQL Editor after 0001_init.sql. Safe to re-run.
-- RLS and grants from 0001 cover the new columns: public read, service-role writes only.

/* ------------------------------------------------------------------ */
/* models: which provider serves the model, and its free daily budget   */
/* ------------------------------------------------------------------ */

-- The column now holds any provider's model id, not only OpenRouter slugs.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'models' and column_name = 'openrouter_id') then
    alter table public.models rename column openrouter_id to api_model_id;
  end if;
end $$;

alter table public.models add column if not exists provider    text    not null default 'openrouter';
alter table public.models add column if not exists is_free     boolean not null default false;
alter table public.models add column if not exists daily_limit integer;

alter table public.models drop constraint if exists models_provider_check;
alter table public.models add constraint models_provider_check
  check (provider in ('openrouter', 'google', 'groq', 'manual'));
alter table public.models drop constraint if exists models_daily_limit_check;
alter table public.models add constraint models_daily_limit_check
  check (daily_limit is null or daily_limit > 0);
-- OpenRouter models are only free when their id ends in ":free".
alter table public.models drop constraint if exists models_openrouter_free_check;
alter table public.models add constraint models_openrouter_free_check
  check (not (provider = 'openrouter' and is_free) or api_model_id like '%:free');

comment on column public.models.api_model_id is 'Model id at the provider: an OpenRouter slug, a Gemini or Groq model name, or manual/<key> for answers pasted from free web apps.';
comment on column public.models.provider    is 'Who serves the model: openrouter, google (AI Studio), groq, or manual (never called by the runner).';
comment on column public.models.is_free     is 'The runner refuses any model where this is false. This project never uses paid models.';
comment on column public.models.daily_limit is 'Max requests per day the runner may send, set under the provider''s free limit with a safety margin. Null for manual models.';

/* ------------------------------------------------------------------ */
/* responses: outcome of each task, and where the answer came from      */
/* ------------------------------------------------------------------ */

alter table public.responses add column if not exists status     text    not null default 'ok';
alter table public.responses add column if not exists error      text;
alter table public.responses add column if not exists source     text    not null default 'api';
alter table public.responses add column if not exists tokens_in  integer;
alter table public.responses add column if not exists tokens_out integer;
alter table public.responses add column if not exists latency_ms integer;

alter table public.responses drop constraint if exists responses_status_check;
alter table public.responses add constraint responses_status_check check (status in ('ok', 'error', 'skipped'));
alter table public.responses drop constraint if exists responses_source_check;
alter table public.responses add constraint responses_source_check check (source in ('api', 'manual'));
-- Failed and skipped tasks always say why; answers never carry an error.
alter table public.responses drop constraint if exists responses_error_check;
alter table public.responses add constraint responses_error_check check ((status = 'ok') = (error is null));
alter table public.responses drop constraint if exists responses_manual_ok_check;
alter table public.responses add constraint responses_manual_ok_check check (source = 'api' or status = 'ok');
alter table public.responses drop constraint if exists responses_tokens_check;
alter table public.responses add constraint responses_tokens_check
  check ((tokens_in is null or tokens_in >= 0) and (tokens_out is null or tokens_out >= 0));

-- Counting today's requests per model, and progress per run.
create index if not exists responses_model_created_idx on public.responses (model_id, created_at);
create index if not exists responses_run_status_idx on public.responses (run_id, status);

comment on column public.responses.status     is 'ok: answered. error: failed after retries (see error). skipped: not sent because a daily limit was reached; retried with "resume skipped".';
comment on column public.responses.error      is 'Why the task failed or was skipped. Null when status is ok.';
comment on column public.responses.source     is 'api: collected by the runner. manual: pasted from a free web app (ChatGPT, Claude, DeepSeek), a sample.';
comment on column public.responses.tokens_in  is 'Prompt tokens reported by the provider. Null for manual answers.';
comment on column public.responses.tokens_out is 'Output tokens reported by the provider, including reasoning tokens. Null for manual answers.';

/* ------------------------------------------------------------------ */
/* runs: the task set, progress, and a lease so one worker runs at once */
/* ------------------------------------------------------------------ */

alter table public.runs add column if not exists total_tasks  integer     not null default 0;
alter table public.runs add column if not exists done_tasks   integer     not null default 0;
alter table public.runs add column if not exists is_dry_run   boolean     not null default false;
alter table public.runs add column if not exists prompt_ids   uuid[]      not null default '{}';
alter table public.runs add column if not exists model_ids    uuid[]      not null default '{}';
alter table public.runs add column if not exists locked_until timestamptz;

alter table public.runs drop constraint if exists runs_tasks_check;
alter table public.runs add constraint runs_tasks_check check (total_tasks >= 0 and done_tasks >= 0);

comment on column public.runs.total_tasks  is 'Prompt x model pairs in this run (API models only; manual answers are extra).';
comment on column public.runs.done_tasks   is 'Tasks with a response (ok, error or skipped). The run completes when this reaches total_tasks.';
comment on column public.runs.is_dry_run   is 'A 2 prompts x 2 models test run. Left out of dashboard metrics.';
comment on column public.runs.prompt_ids   is 'Prompts this run asks, fixed when the run is created.';
comment on column public.runs.model_ids    is 'API models this run asks, fixed when the run is created.';
comment on column public.runs.locked_until is 'Lease held by the worker processing the run, so two workers never send the same task.';

/* ------------------------------------------------------------------ */
/* One-time prompt selection: 20 active, 5 per category                 */
/* ------------------------------------------------------------------ */
-- Runs once with this migration. Later toggles in the app are never reset
-- (scripts/seed.ts only sets "active" when it first inserts a prompt).
update public.prompts set active = text in (
  -- discovery
  'What''s the best tool to find someone''s work email from their LinkedIn profile?',
  'Our SDR team needs verified phone numbers for decision makers. Which tools actually have good mobile coverage?',
  'Recommend a cheap email finder for a small agency doing cold outreach, under $100 a month.',
  'I''m a recruiter. What tool can I use to get candidate emails and phone numbers from LinkedIn?',
  'Need a tool for bulk email lookup from a list of names and company domains. What do you recommend?',
  -- comparison
  'Apollo vs Lusha for finding phone numbers: which is better for SMB sales?',
  'Hunter.io or Snov.io for a small team doing cold email?',
  'Compare RocketReach, Lusha and AeroLeads on data accuracy and pricing.',
  'ZoomInfo vs Apollo: is ZoomInfo worth the extra cost for a mid-market team?',
  'Kaspr vs Lusha for European phone numbers?',
  -- alternative
  'What''s a cheaper alternative to ZoomInfo for a startup?',
  'Apollo''s data quality has gotten worse for us. What should we switch to?',
  'Looking for Lusha alternatives with more credits per month.',
  'Good alternatives to Hunter.io that also give phone numbers?',
  'Best free or freemium alternatives to ZoomInfo?',
  -- how-to
  'How do I find the email address of a hiring manager at a specific company?',
  'How can I get a prospect''s direct phone number without cold calling the switchboard?',
  'How do I build a list of 500 HR directors with verified emails?',
  'How do recruiters find personal contact info for passive candidates?',
  'What''s the fastest way to enrich a CSV of company names with decision-maker contacts?'
);
