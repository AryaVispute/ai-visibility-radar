-- AI Visibility Radar: truncation flag and per-model output settings.
-- Run once in the Supabase SQL Editor after 0002_runner.sql. Safe to re-run.

/* responses.truncated: the answer stopped at the output-token cap */

alter table public.responses add column if not exists truncated boolean not null default false;

comment on column public.responses.truncated is
  'True when the provider stopped at the output-token cap (finish_reason "length" / MAX_TOKENS). Brands listed late in the answer may be missing.';

-- Backfill: before this column existed the cap was 1,000 tokens, and an answer
-- that used exactly 1,000 output tokens stopped at it.
update public.responses
   set truncated = true
 where source = 'api' and status = 'ok' and tokens_out = 1000 and truncated = false;

/* models: per-model exceptions to the default output settings */

alter table public.models add column if not exists max_output_tokens integer;
alter table public.models add column if not exists reasoning_effort  text;

alter table public.models drop constraint if exists models_max_output_tokens_check;
alter table public.models add constraint models_max_output_tokens_check
  check (max_output_tokens is null or max_output_tokens between 1 and 8000);
alter table public.models drop constraint if exists models_reasoning_effort_check;
alter table public.models add constraint models_reasoning_effort_check
  check (reasoning_effort is null or reasoning_effort in ('low', 'medium', 'high'));

comment on column public.models.max_output_tokens is
  'Output-token cap for this model. Null uses the default (1,500). Set higher only for models that must reason before answering.';
comment on column public.models.reasoning_effort is
  'Reasoning effort sent to the provider. Null sends none (the model''s default).';
