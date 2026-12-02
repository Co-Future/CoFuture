-- Statusrunden (roadmap): a recurring short exchange with fixed questions, e.g. Mondays 9:00 Uhr.
-- Each one is a normal exchange with names, started by pg_cron through create_round(), so every rule
-- of a normal start applies. After closing, the analysis job adds a status report: progress,
-- blockers and tasks with deadlines, every point with sources (pseudonyms, as everywhere).
-- The team lead sets it up per team. Everyone in the team sees the same settings and reports.

create table public.status_checks (
  team_id uuid primary key references public.teams (id) on delete cascade,
  questions text[] not null default array[
    'Was hast du seit der letzten Statusrunde geschafft?',
    'Was steht bei dir als Nächstes an?',
    'Was blockiert dich oder wobei brauchst du Hilfe?'
  ] check (cardinality(questions) between 1 and 5),
  -- ISO weekday (1 = Monday) and local time in Europe/Berlin.
  weekday integer not null default 1 check (weekday between 1 and 7),
  start_time time not null default '09:00',
  -- How long each status round stays open.
  duration_hours integer not null default 8 check (duration_hours between 1 and 72),
  active boolean not null default true,
  -- The rounds run in the name of the person who last saved the settings.
  created_by uuid references public.profiles (id) on delete set null,
  next_run_at timestamptz,
  paused_reason text,
  updated_at timestamptz not null default now()
);
alter table public.status_checks enable row level security;
revoke all on public.status_checks from anon, authenticated;
grant select on public.status_checks to authenticated;
create policy "status_checks_select" on public.status_checks for select to authenticated
  using (public.is_team_member(team_id));

alter table public.rounds add column is_status_round boolean not null default false;
comment on column public.rounds.is_status_round is 'Round started as a Statusrunde (status_checks). Fixed at the start.';

-- Set only by start_status_round() (flag lives in that transaction), never changed afterwards.
create function public.mark_status_round()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.is_status_round := coalesce(current_setting('cofuture.status_round', true), '') = 'on';
  else
    new.is_status_round := old.is_status_round;
  end if;
  return new;
end;
$$;
create trigger mark_status_round
  before insert or update on public.rounds
  for each row execute function public.mark_status_round();

-- Status report of a closed status round, written by the analysis job (admin client only).
create table public.status_reports (
  round_id uuid primary key references public.rounds (id) on delete cascade,
  progress jsonb not null default '[]',
  blockers jsonb not null default '[]',
  tasks jsonb not null default '[]',
  model text,
  prompt_version text,
  created_at timestamptz not null default now()
);
alter table public.status_reports enable row level security;
revoke all on public.status_reports from anon, authenticated;
grant select on public.status_reports to authenticated;
create policy "status_reports_select" on public.status_reports for select to authenticated
  using (public.can_see_round(round_id));

-- Next start after p_after at the weekday and local time (Europe/Berlin, summer time included).
create function public.status_next_run(p_weekday integer, p_time time, p_after timestamptz)
returns timestamptz
language plpgsql stable
set search_path = ''
as $$
declare
  d date := (p_after at time zone 'Europe/Berlin')::date;
  candidate timestamptz;
begin
  for i in 0..7 loop
    candidate := ((d + i) + p_time) at time zone 'Europe/Berlin';
    if extract(isodow from d + i) = p_weekday and candidate > p_after then
      return candidate;
    end if;
  end loop;
  return null;
end;
$$;

-- Starts one status round: an exchange with names to everyone in the team except guests, the
-- starter included, in the name of status_checks.created_by. Skips when one is still open.
-- On failure the schedule pauses with a reason.
create function public.start_status_round(p_team_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.status_checks;
  targets jsonb;
  questions jsonb;
  new_id uuid;
begin
  select * into c from public.status_checks where team_id = p_team_id for update;
  if not found then
    return null;
  end if;
  if exists (select 1 from public.rounds where team_id = p_team_id and is_status_round and status = 'open') then
    update public.status_checks set next_run_at = public.status_next_run(weekday, start_time, now()) where team_id = p_team_id;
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
  select jsonb_agg(jsonb_build_object('body', q, 'targets', targets, 'asks_starter', true) order by ord)
  into questions
  from unnest(c.questions) with ordinality as x(q, ord);

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', c.created_by, 'role', 'authenticated')::text, true);
    perform set_config('cofuture.status_round', 'on', true);
    new_id := public.create_round(
      p_team_id, 'exchange', questions, now() + make_interval(hours => c.duration_hours),
      'Statusrunde: kurz und konkret. AsyncMeet fasst Fortschritt, Blocker und Aufgaben zusammen.',
      null, null, null, false
    );
    perform set_config('cofuture.status_round', 'off', true);
  exception when others then
    perform set_config('cofuture.status_round', 'off', true);
    update public.status_checks
    set active = false, next_run_at = null,
        paused_reason = case when sqlstate = '42501' then 'starter_left' when sqlerrm like 'nobody%' then 'too_few' else 'failed' end
    where team_id = p_team_id;
    return null;
  end;

  update public.status_checks
  set next_run_at = public.status_next_run(weekday, start_time, now()), paused_reason = null
  where team_id = p_team_id;
  return new_id;
end;
$$;
revoke execute on function public.start_status_round(uuid) from public, anon, authenticated;

-- Settings for the team lead. p_start_now starts one right away (if none is open).
create function public.set_status_check(
  p_team_id uuid,
  p_questions text[],
  p_weekday integer,
  p_start_time time,
  p_duration_hours integer,
  p_active boolean,
  p_start_now boolean default false
)
returns public.status_checks
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.status_checks;
  qs text[];
begin
  if not public.is_team_lead(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only the team lead sets up status rounds' using errcode = '42501';
  end if;
  select array_agg(trim(q) order by ord) into qs
  from unnest(p_questions) with ordinality as x(q, ord) where trim(q) <> '';
  if coalesce(cardinality(qs), 0) not between 1 and 5
     or exists (select 1 from unnest(qs) q where char_length(q) not between 3 and 300) then
    raise exception 'between 1 and 5 questions of 3 to 300 characters' using errcode = 'P0001', hint = 'invalid_questions';
  end if;
  if p_weekday not between 1 and 7 or p_duration_hours not between 1 and 72 then
    raise exception 'invalid schedule' using errcode = 'P0001', hint = 'invalid_schedule';
  end if;

  insert into public.status_checks (team_id, questions, weekday, start_time, duration_hours, active, created_by, next_run_at, paused_reason, updated_at)
  values (p_team_id, qs, p_weekday, p_start_time, p_duration_hours, p_active, (select auth.uid()),
          case when p_active then public.status_next_run(p_weekday, p_start_time, now()) end, null, now())
  on conflict (team_id) do update
    set questions = excluded.questions, weekday = excluded.weekday, start_time = excluded.start_time,
        duration_hours = excluded.duration_hours, active = excluded.active, created_by = excluded.created_by,
        next_run_at = excluded.next_run_at, paused_reason = null, updated_at = now();

  if p_active and p_start_now then
    perform public.start_status_round(p_team_id);
    -- Keep the regular rhythm after starting one now.
    update public.status_checks set next_run_at = public.status_next_run(weekday, start_time, now())
    where team_id = p_team_id and active;
  end if;

  select * into c from public.status_checks where team_id = p_team_id;
  return c;
end;
$$;
revoke execute on function public.set_status_check(uuid, text[], integer, time, integer, boolean, boolean) from public, anon;
grant execute on function public.set_status_check(uuid, text[], integer, time, integer, boolean, boolean) to authenticated;

create function public.run_status_checks()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  t uuid;
  started integer := 0;
begin
  for t in select team_id from public.status_checks where active and next_run_at <= now() order by next_run_at loop
    if public.start_status_round(t) is not null then
      started := started + 1;
    end if;
  end loop;
  return started;
end;
$$;
revoke execute on function public.run_status_checks() from public, anon, authenticated;

select cron.schedule('run-status-checks', '*/15 * * * *', $$select public.run_status_checks()$$);
