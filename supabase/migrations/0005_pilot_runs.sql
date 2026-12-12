-- AI Visibility Radar: pilot runs and token-cap fixes.
-- Run once in the Supabase SQL Editor after 0004_analysis.sql. Safe to re-run.
-- A pilot run is kept and browsable but left out of headline metrics and trends
-- by default (it was collected before the token-cap fixes).

alter table public.runs add column if not exists is_pilot boolean not null default false;
alter table public.runs add column if not exists label text;

alter table public.runs drop constraint if exists runs_label_length_check;
alter table public.runs add constraint runs_label_length_check check (label is null or char_length(label) <= 80);

comment on column public.runs.is_pilot is 'Pilot runs are excluded from headline metrics and trends unless chosen explicitly.';
comment on column public.runs.label    is 'Optional short name shown next to the run date, e.g. "Pilot (before token fixes)".';

-- The first full run (12 Dec 2026), collected before the Nemotron/Qwen token-cap fixes.
update public.runs
set is_pilot = true, label = 'Pilot (before token fixes)'
where id = 'b20f41a6-75d1-48dd-a50e-a595bf4fa339';

-- Token-cap fixes (aiming for zero truncated answers):
-- reasoning_effort may be "none" (Groq Qwen answers with reasoning off), and a
-- model may continue an answer cut off at its cap (Groq allows Qwen only
-- ~1,000 output tokens a minute, so its cap can't be raised).
alter table public.models drop constraint if exists models_reasoning_effort_check;
alter table public.models add constraint models_reasoning_effort_check
  check (reasoning_effort is null or reasoning_effort in ('none', 'low', 'medium', 'high'));

alter table public.models add column if not exists max_continuations integer not null default 0;
alter table public.models drop constraint if exists models_max_continuations_check;
alter table public.models add constraint models_max_continuations_check check (max_continuations between 0 and 3);

comment on column public.models.max_continuations is 'Follow-up "continue" requests sent when an answer stops at the output cap (each counts toward daily_limit).';

alter table public.responses add column if not exists continuations integer not null default 0;
alter table public.responses drop constraint if exists responses_continuations_check;
alter table public.responses add constraint responses_continuations_check check (continuations between 0 and 3);
comment on column public.responses.continuations is 'How many "continue" requests were joined into this answer.';
