-- Step 10, part 1 (ADR 014): access rules the form "Frage" relies on.
--   - Targeted questions and their answers stay with the people they address, also in older views,
--     analysis jobs and list titles.
--   - Rounds and answers are written only through functions.
--   - Pseudonyms stay unique after somebody removed their answers.
-- Compatible with the app version before this step.

-- ---------------------------------------------------------------------------
-- Full texts contain the answers to all questions: only for people who see every question.
-- Your own answer stays readable.
-- ---------------------------------------------------------------------------
create or replace view public.round_responses with (security_invoker = false) as
select
  r.id,
  r.round_id,
  r.pseudonym,
  case when not ro.anonymous and tm.show_real_name then p.display_name end as display_name,
  r.source,
  r.body,
  r.created_at,
  r.updated_at,
  (r.author_id = (select auth.uid())) as is_own
from public.responses r
join public.rounds ro on ro.id = r.round_id
left join public.team_members tm on tm.team_id = ro.team_id and tm.user_id = r.author_id
left join public.profiles p on p.id = r.author_id
where public.can_see_round(ro.id)
  and (
    r.author_id = (select auth.uid())
    or (ro.status <> 'open' and not public.round_has_hidden_questions(ro.id))
  );
revoke all on public.round_responses from anon, authenticated;
grant select on public.round_responses to authenticated;

-- ---------------------------------------------------------------------------
-- Raw model output covers all questions. It moves to a table only the server reads.
-- The trigger keeps this true whatever the app writes.
-- ---------------------------------------------------------------------------
create table public.analysis_job_details (
  job_id uuid primary key references public.analysis_jobs (id) on delete cascade,
  raw jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.analysis_job_details enable row level security;
revoke all on public.analysis_job_details from anon, authenticated;
grant all on public.analysis_job_details to service_role;

insert into public.analysis_job_details (job_id, raw)
select id, result -> 'raw' from public.analysis_jobs
where kind = 'analyze' and result ? 'raw' and result -> 'raw' is not null;
update public.analysis_jobs set result = result - 'raw' where kind = 'analyze' and result ? 'raw';

create function public.move_analysis_raw()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'analyze' and new.result ? 'raw' then
    insert into public.analysis_job_details (job_id, raw) values (new.id, new.result -> 'raw')
    on conflict (job_id) do update set raw = excluded.raw, created_at = now();
    new.result := new.result - 'raw';
  end if;
  return new;
end;
$$;
revoke execute on function public.move_analysis_raw() from public, anon, authenticated;
-- Only on update: jobs are created without a result (and the detail row needs the job to exist).
create trigger move_analysis_raw
  before update of result on public.analysis_jobs
  for each row execute function public.move_analysis_raw();

-- ---------------------------------------------------------------------------
-- List title: only a question that everyone who sees the round may read.
-- ---------------------------------------------------------------------------
-- The first question for everyone. If all questions are targeted, the first one, but only when all
-- of them address the same people. Otherwise a neutral title.
create function public.round_safe_title(p_round_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  with q as (
    select rq.position, rq.body,
      coalesce((
        select array_agg(t.user_id order by t.user_id)
        from public.round_question_targets t where t.question_id = rq.id
      ), '{}'::uuid[]) as targets
    from public.round_questions rq
    where rq.round_id = p_round_id
  )
  select coalesce(
    (select body from q where targets = '{}'::uuid[] order by position limit 1),
    case when (select count(distinct targets) from q) = 1
      then (select body from q order by position limit 1)
    end,
    'Gezielte Fragen'
  );
$$;
revoke execute on function public.round_safe_title(uuid) from public, anon, authenticated;

-- Correct existing titles. The guard freezes titles after the first answer, so it pauses here.
alter table public.rounds disable trigger guard_round_update;
update public.rounds r
set question = 'Gezielte Fragen'
where exists (select 1 from public.round_questions q where q.round_id = r.id)
  and public.round_safe_title(r.id) = 'Gezielte Fragen';
alter table public.rounds enable trigger guard_round_update;

-- Decisions in the knowledge store carry that title; their embedding is calculated again.
update public.knowledge_items k
set question = r.question, embedding = null, embedding_model = null, embed_attempts = 0, embed_locked_at = null
from public.rounds r
where r.id = k.round_id and k.kind = 'decision' and r.question = 'Gezielte Fragen' and k.question <> r.question;

-- ---------------------------------------------------------------------------
-- Start: same function as before, with the safe title and a visible origin.
-- ---------------------------------------------------------------------------
create or replace function public.create_exchange(
  p_team_id uuid,
  p_questions jsonb,
  p_deadline timestamptz default null,
  p_context text default null,
  p_parent_round_id uuid default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
  q jsonb;
  q_id uuid;
  pos integer := 0;
  target uuid;
begin
  if not public.is_team_member(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only team members can start an exchange' using errcode = '42501';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 50 then
    raise exception 'between 1 and 50 questions' using errcode = 'P0001', hint = 'invalid_questions';
  end if;
  if p_deadline is not null and p_deadline <= now() then
    raise exception 'deadline must be in the future' using errcode = 'P0001', hint = 'invalid_deadline';
  end if;
  if p_parent_round_id is not null and not public.can_see_round(p_parent_round_id) then
    raise exception 'origin round not found' using errcode = 'P0001', hint = 'invalid_parent';
  end if;

  insert into public.rounds (team_id, question, context, deadline, parent_round_id, created_by)
  values (
    p_team_id, trim(p_questions -> 0 ->> 'body'),
    nullif(trim(coalesce(p_context, '')), ''), p_deadline, p_parent_round_id, (select auth.uid())
  )
  returning id into new_id;

  for q in select * from jsonb_array_elements(p_questions) loop
    insert into public.round_questions (round_id, position, body, asks_starter)
    values (new_id, pos, trim(q ->> 'body'), coalesce((q ->> 'asks_starter')::boolean, false))
    returning id into q_id;
    for target in select (jsonb_array_elements_text(coalesce(q -> 'targets', '[]'::jsonb)))::uuid loop
      if not exists (select 1 from public.team_members where team_id = p_team_id and user_id = target) then
        raise exception 'targets must be team members' using errcode = 'P0001', hint = 'invalid_target';
      end if;
      insert into public.round_question_targets (question_id, user_id) values (q_id, target) on conflict do nothing;
    end loop;
    pos := pos + 1;
  end loop;

  update public.rounds set question = public.round_safe_title(new_id) where id = new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Writing: rounds only through functions, answers only through save_answers.
-- ---------------------------------------------------------------------------
revoke insert on public.rounds from authenticated;
revoke insert, update, delete on public.responses from authenticated;
revoke update (body, source) on public.responses from authenticated;
-- The title follows the questions, so it cannot be overwritten with other content.
revoke update (question, context) on public.rounds from authenticated;

-- Follow-up questions and voice answers only in exchanges you can see.
drop policy "round_clarifications_insert" on public.round_clarifications;
create policy "round_clarifications_insert" on public.round_clarifications for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and answer is null and answered_by is null and answered_at is null
    and public.can_see_round(round_id)
    and exists (select 1 from public.rounds r where r.id = round_id and r.status = 'open')
    and (
      question_id is null
      or exists (
        select 1 from public.round_questions q
        where q.id = round_clarifications.question_id and q.round_id = round_clarifications.round_id
          and public.can_see_question(q.id)
      )
    )
  );

drop policy "jobs_insert_transcribe" on public.analysis_jobs;
create policy "jobs_insert_transcribe" on public.analysis_jobs for insert to authenticated
  with check (
    kind = 'transcribe'
    and status = 'pending'
    and attempts = 0
    and created_by = (select auth.uid())
    and payload ->> 'path' like (select auth.uid())::text || '/%'
    and public.round_accepts_answers(round_id)
    and public.can_see_round(round_id)
  );

-- ---------------------------------------------------------------------------
-- Pseudonyms: one above the highest number in use. Counting rows gave out a number twice
-- after somebody removed their answers, and nobody new could answer any more.
-- ---------------------------------------------------------------------------
create or replace function public.assign_pseudonym()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  next_number int;
begin
  perform pg_advisory_xact_lock(hashtext(new.round_id::text));
  select coalesce(max(substring(pseudonym from '^A(\d+)$')::int), 0) + 1 into next_number
  from public.responses where round_id = new.round_id;
  new.pseudonym := 'A' || lpad(next_number::text, greatest(2, length(next_number::text)), '0');
  return new;
end;
$$;
