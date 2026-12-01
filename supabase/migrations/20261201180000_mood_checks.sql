-- Stimmungsbild (roadmap): a short anonymous poll with a scale and an optional comment, repeated by pg_cron.
-- Builds on anonymous rounds (step 10b): every mood check is an anonymous poll, so the thresholds
-- (5 participants, 5 answers) and the deletion of the link to people apply unchanged.
-- The team lead sets it up per team. Everyone in the team sees the same history.

create type public.mood_cadence as enum ('weekly', 'biweekly', 'monthly');

create table public.mood_checks (
  team_id uuid primary key references public.teams (id) on delete cascade,
  question text not null default 'Wie geht es dir gerade mit der Arbeit im Team?'
    check (char_length(question) between 3 and 200),
  cadence public.mood_cadence not null default 'weekly',
  -- How long each mood check stays open.
  duration_days integer not null default 3 check (duration_days between 1 and 7),
  active boolean not null default true,
  -- The rounds run in the name of the person who last saved the settings (they start the round).
  created_by uuid references public.profiles (id) on delete set null,
  next_run_at timestamptz,
  -- Why the schedule stopped by itself (e.g. fewer than 5 people), shown to the team.
  paused_reason text,
  updated_at timestamptz not null default now()
);
alter table public.mood_checks enable row level security;
revoke all on public.mood_checks from anon, authenticated;
grant select on public.mood_checks to authenticated;
-- Same view for all: everyone in the team sees the settings. Changes only through set_mood_check().
create policy "mood_checks_select" on public.mood_checks for select to authenticated
  using (public.is_team_member(team_id));

alter table public.rounds add column is_mood_check boolean not null default false;
comment on column public.rounds.is_mood_check is 'Round started as a Stimmungsbild (mood_checks). Fixed at the start.';

-- Marks rounds created by start_mood_round(). The flag lives only in that transaction.
create function public.mark_mood_round()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_mood_check := coalesce(current_setting('cofuture.mood_round', true), '') = 'on';
  return new;
end;
$$;
create trigger mark_mood_round
  before insert on public.rounds
  for each row execute function public.mark_mood_round();

-- is_anonymous and is_mood_check never change after the start.
create or replace function public.guard_round_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_anonymous := old.is_anonymous;
  new.is_mood_check := old.is_mood_check;

  if new.status is distinct from old.status then
    if not ((old.status = 'open' and new.status = 'closed') or (old.status = 'closed' and new.status = 'decided')) then
      raise exception 'invalid status change from % to %', old.status, new.status
        using errcode = 'P0001', hint = 'invalid_status';
    end if;
    if new.status = 'decided' and not exists (select 1 from public.decisions where round_id = old.id) then
      raise exception 'a round is decided only together with a decision' using errcode = 'P0001', hint = 'decision_missing';
    end if;
    if new.status = 'closed' then
      new.closed_at := now();
    end if;
  else
    new.closed_at := old.closed_at;
  end if;

  if (new.question is distinct from old.question or new.context is distinct from old.context)
     and exists (select 1 from public.responses where round_id = old.id) then
    raise exception 'question cannot change after the first answer' using errcode = 'P0001', hint = 'question_frozen';
  end if;

  if new.deadline is distinct from old.deadline
     and (old.status <> 'open' or (new.deadline is not null and new.deadline <= now())) then
    raise exception 'deadline can only move into the future while the round is open'
      using errcode = 'P0001', hint = 'invalid_deadline';
  end if;

  return new;
end;
$$;

create function public.mood_interval(p_cadence public.mood_cadence)
returns interval
language sql immutable
set search_path = ''
as $$
  select case p_cadence when 'weekly' then interval '7 days' when 'biweekly' then interval '14 days' else interval '1 month' end;
$$;

-- Starts one mood check for the team: an anonymous poll with one scale question to everyone in the
-- team except guests, the starter included. Runs in the name of mood_checks.created_by, through
-- create_round(), so every rule of a normal start applies. Skips when one is still open.
-- On failure (fewer than 5 people, starter left the team) the schedule pauses with a reason.
create function public.start_mood_round(p_team_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.mood_checks;
  targets jsonb;
  new_id uuid;
begin
  select * into c from public.mood_checks where team_id = p_team_id for update;
  if not found then
    return null;
  end if;
  if exists (select 1 from public.rounds where team_id = p_team_id and is_mood_check and status = 'open') then
    update public.mood_checks set next_run_at = now() + public.mood_interval(cadence) where team_id = p_team_id;
    return null;
  end if;

  select coalesce(jsonb_agg(tm.user_id), '[]'::jsonb) into targets
  from public.team_members tm
  join public.teams t on t.id = tm.team_id
  where tm.team_id = p_team_id
    and tm.user_id is distinct from c.created_by
    and not exists (
      select 1 from public.organization_members om
      where om.organization_id = t.organization_id and om.user_id = tm.user_id and om.role::text = 'guest'
    );

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', c.created_by, 'role', 'authenticated')::text, true);
    perform set_config('cofuture.mood_round', 'on', true);
    new_id := public.create_round(
      p_team_id, 'poll',
      jsonb_build_array(jsonb_build_object('body', c.question, 'answer_type', 'scale', 'targets', targets, 'asks_starter', true)),
      now() + make_interval(days => c.duration_days),
      null, null, null, null, true
    );
    perform set_config('cofuture.mood_round', 'off', true);
  exception when others then
    perform set_config('cofuture.mood_round', 'off', true);
    update public.mood_checks
    set active = false,
        next_run_at = null,
        paused_reason = case
          when sqlerrm like 'anonymous needs%' then 'too_few'
          when sqlstate = '42501' then 'starter_left'
          else 'failed'
        end
    where team_id = p_team_id;
    return null;
  end;

  update public.mood_checks
  set next_run_at = now() + public.mood_interval(cadence), paused_reason = null
  where team_id = p_team_id;
  return new_id;
end;
$$;
revoke execute on function public.start_mood_round(uuid) from public, anon, authenticated;

-- Settings for the team lead. Saving with active = true starts a mood check right away if none is open.
create function public.set_mood_check(
  p_team_id uuid,
  p_question text,
  p_cadence public.mood_cadence,
  p_duration_days integer,
  p_active boolean
)
returns public.mood_checks
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.mood_checks;
begin
  if not public.is_team_lead(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only the team lead sets up the mood check' using errcode = '42501';
  end if;
  if p_duration_days not between 1 and 7 or (p_cadence = 'weekly' and p_duration_days > 6) then
    raise exception 'a mood check closes before the next one starts' using errcode = 'P0001', hint = 'invalid_duration';
  end if;
  if char_length(trim(coalesce(p_question, ''))) not between 3 and 200 then
    raise exception 'question between 3 and 200 characters' using errcode = 'P0001', hint = 'invalid_question';
  end if;

  insert into public.mood_checks (team_id, question, cadence, duration_days, active, created_by, next_run_at, paused_reason, updated_at)
  values (p_team_id, trim(p_question), p_cadence, p_duration_days, p_active, (select auth.uid()), null, null, now())
  on conflict (team_id) do update
    set question = excluded.question, cadence = excluded.cadence, duration_days = excluded.duration_days,
        active = excluded.active, created_by = excluded.created_by, paused_reason = null, updated_at = now(),
        -- Keep the rhythm when only details change; restart it when the schedule is switched on again.
        next_run_at = case when excluded.active and public.mood_checks.active then public.mood_checks.next_run_at end;

  if p_active then
    select * into c from public.mood_checks where team_id = p_team_id;
    if c.next_run_at is null then
      perform public.start_mood_round(p_team_id);
    end if;
  else
    update public.mood_checks set next_run_at = null where team_id = p_team_id;
  end if;

  select * into c from public.mood_checks where team_id = p_team_id;
  return c;
end;
$$;
revoke execute on function public.set_mood_check(uuid, text, public.mood_cadence, integer, boolean) from public, anon;
grant execute on function public.set_mood_check(uuid, text, public.mood_cadence, integer, boolean) to authenticated;

-- pg_cron: starts due mood checks every 15 minutes.
create function public.run_mood_checks()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  t uuid;
  started integer := 0;
begin
  for t in select team_id from public.mood_checks where active and next_run_at <= now() order by next_run_at loop
    if public.start_mood_round(t) is not null then
      started := started + 1;
    end if;
  end loop;
  return started;
end;
$$;
revoke execute on function public.run_mood_checks() from public, anon, authenticated;

select cron.schedule('run-mood-checks', '*/15 * * * *', $$select public.run_mood_checks()$$);
