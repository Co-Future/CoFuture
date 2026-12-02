-- KI-Pipeline erweitern (roadmap): besides the perspective map, AsyncMeet can extract processes,
-- use cases, problems and requirements from an exchange. Every finding is marked as literal
-- (quote checked in code against the answer) or derived, and has sources like everything else.
-- Opt-in per round: rounds.analysis_mode = 'requirements'.

alter table public.rounds add column analysis_mode text not null default 'standard'
  check (analysis_mode in ('standard', 'requirements'));
comment on column public.rounds.analysis_mode is
  'standard: perspective map. requirements: also processes, use cases, problems and requirements (round_findings).';

create table public.round_findings (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  question_id uuid not null references public.round_questions (id) on delete cascade,
  kind text not null check (kind in ('process', 'use_case', 'problem', 'requirement')),
  title text not null check (char_length(title) between 1 and 300),
  -- literal: the quote appears in one of the source answers (checked in code). derived: interpretation.
  basis text not null check (basis in ('literal', 'derived')),
  quote text,
  -- process: trigger, steps[], actors[], pain_point. use_case: actor, goal, benefit. others: description.
  details jsonb not null default '{}',
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  source_ids text[] not null check (cardinality(source_ids) >= 1),
  position integer not null default 0,
  model text,
  prompt_version text,
  created_at timestamptz not null default now()
);
create index round_findings_round on public.round_findings (round_id, position);
alter table public.round_findings enable row level security;
revoke all on public.round_findings from anon, authenticated;
grant select on public.round_findings to authenticated;
-- Same rule as the perspective map: only findings of questions you may see.
create policy round_findings_select on public.round_findings for select to authenticated
  using (public.can_see_question(question_id));

-- Starter or team lead switch the extended analysis on (at the start, or later for a closed exchange).
create function public.set_round_analysis_mode(p_round_id uuid, p_mode text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.rounds;
begin
  select * into r from public.rounds where id = p_round_id;
  if not found or not public.can_see_round(p_round_id) then
    raise exception 'round not found' using errcode = 'P0002';
  end if;
  if public.is_guest_for_team(r.team_id) or not (r.created_by = (select auth.uid()) or public.is_team_lead(r.team_id)) then
    raise exception 'only the starter or the team lead' using errcode = '42501';
  end if;
  if r.form <> 'exchange' or r.is_anonymous then
    raise exception 'only for exchanges with names' using errcode = 'P0001', hint = 'not_supported';
  end if;
  if p_mode not in ('standard', 'requirements') then
    raise exception 'unknown mode' using errcode = 'P0001', hint = 'invalid_mode';
  end if;
  update public.rounds set analysis_mode = p_mode where id = p_round_id;
end;
$$;
revoke execute on function public.set_round_analysis_mode(uuid, text) from public, anon;
grant execute on function public.set_round_analysis_mode(uuid, text) to authenticated;
