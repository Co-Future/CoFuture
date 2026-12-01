-- Step 10b: anonymous rounds (ADR 014, "Anonyme Runden").
--
-- Anonymous means: nobody in the app sees who answered what, the lead and the starter included.
-- The database enforces it:
--   * "anonymous" or "with names" is fixed at the start (rounds.is_anonymous, never changes).
--     Defaults: exchange and poll with names, vote anonymous from 5 eligible voters.
--   * Anonymous needs at least 5 people asked, and all of them get the same questions.
--   * While open, responses keep the author (one answer per person, own answer editable, RLS: own only).
--   * On closing, the answers move to anonymous_answers with a random source id per question
--     (A01, A02 …, valid only within that question), without author, time or order of arrival.
--     The responses, and with them the link to people, are deleted, as are transcription jobs.
--   * Contents only from 5 participants and only for questions with at least 5 answers.
--     Below that: no counts, no analysis, no knowledge entry, no decision.
--   * Clarifications in anonymous rounds show no name to the starter.
--
-- The legacy column rounds.anonymous is always true and says nothing; it stays untouched.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.rounds add column is_anonymous boolean not null default false;
comment on column public.rounds.is_anonymous is
  'ADR 014: true = nobody sees who answered what. Fixed at the start. Not the legacy column "anonymous".';

alter table public.decisions add column is_anonymous boolean;
comment on column public.decisions.is_anonymous is
  'Whether the round behind the decision was anonymous. Null for decisions from before step 10b.';

-- Smallest group for anonymous rounds: at least this many asked, participants and answers per question.
create function public.anonymity_threshold()
returns integer
language sql immutable
set search_path = ''
as $$ select 5 $$;

-- ---------------------------------------------------------------------------
-- Anonymous answers: no author, no time, random source id per question
-- ---------------------------------------------------------------------------
create table public.anonymous_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.round_questions (id) on delete cascade,
  source_id text not null check (source_id ~ '^A\d+$'),
  body text not null,
  choice integer[],
  comment text,
  unique (question_id, source_id)
);
alter table public.anonymous_answers enable row level security;
-- No policies: read only through anonymous_round_answers(), which checks rights and thresholds.
revoke all on public.anonymous_answers from anon, authenticated;

-- Answers of a closed anonymous round you may see, only for questions above the thresholds.
create function public.anonymous_round_answers(p_round_id uuid)
returns table (question_id uuid, source_id text, body text, choice integer[], comment text)
language sql stable security definer
set search_path = ''
as $$
  select a.question_id, a.source_id, a.body, a.choice, a.comment
  from public.anonymous_answers a
  join public.round_questions q on q.id = a.question_id
  join public.rounds r on r.id = q.round_id
  where r.id = p_round_id
    and r.is_anonymous
    and r.status <> 'open'
    and coalesce(r.answered_count, 0) >= public.anonymity_threshold()
    and coalesce(q.answered_count, 0) >= public.anonymity_threshold()
    and public.can_see_question(q.id)
  order by q.position, a.source_id;
$$;
revoke execute on function public.anonymous_round_answers(uuid) from public, anon;
grant execute on function public.anonymous_round_answers(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Starting a round: anonymous or with names
-- ---------------------------------------------------------------------------
drop function public.create_round(uuid, public.round_form, jsonb, timestamptz, text, uuid, public.majority_rule, integer);

create function public.create_round(
  p_team_id uuid,
  p_form public.round_form,
  p_questions jsonb,
  p_deadline timestamptz default null,
  p_context text default null,
  p_parent_round_id uuid default null,
  p_majority public.majority_rule default null,
  p_quorum_percent integer default null,
  p_anonymous boolean default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  new_id uuid;
  q jsonb;
  q_id uuid;
  q_type public.answer_type;
  q_options text[];
  q_targets uuid[];
  first_targets uuid[];
  first_starter boolean;
  q_starter boolean;
  asked integer;
  pos integer := 0;
  eligible integer;
  anon boolean;
  round_asked integer;
begin
  if not public.is_team_member(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only team members can start a round' using errcode = '42501';
  end if;
  if p_form is null or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 50 then
    raise exception 'between 1 and 50 questions' using errcode = 'P0001', hint = 'invalid_questions';
  end if;
  if p_form in ('question', 'vote') and jsonb_array_length(p_questions) <> 1 then
    raise exception 'this form has exactly one question' using errcode = 'P0001', hint = 'invalid_questions';
  end if;
  if (p_form = 'vote') <> (p_majority is not null) or (p_form = 'vote') <> (p_quorum_percent is not null)
     or p_quorum_percent not between 1 and 100 then
    raise exception 'a vote needs a majority rule and a quorum' using errcode = 'P0001', hint = 'invalid_vote_rules';
  end if;
  -- A question stays open until it is marked as settled.
  if p_deadline is not null and (p_form = 'question' or p_deadline <= now()) then
    raise exception 'deadline must be in the future' using errcode = 'P0001', hint = 'invalid_deadline';
  end if;
  if p_parent_round_id is not null and not public.can_see_round(p_parent_round_id) then
    raise exception 'origin round not found' using errcode = 'P0001', hint = 'invalid_parent';
  end if;
  if p_form = 'question' and p_anonymous then
    raise exception 'a question is never anonymous' using errcode = 'P0001', hint = 'anonymous_not_allowed';
  end if;

  -- Eligible voters: the whole team without guests (same rule as the asked list below).
  if p_form = 'vote' then
    select count(*) into eligible
    from public.team_members tm
    where tm.team_id = p_team_id
      and not exists (
        select 1 from public.teams t
        join public.organization_members om on om.organization_id = t.organization_id
        where t.id = p_team_id and om.user_id = tm.user_id and om.role::text = 'guest'
      );
  end if;
  -- Defaults: a vote is anonymous from 5 eligible voters, everything else with names.
  anon := coalesce(p_anonymous, p_form = 'vote' and eligible >= public.anonymity_threshold());

  insert into public.rounds
    (team_id, form, question, context, deadline, parent_round_id, created_by, majority, quorum_percent, is_anonymous)
  values (
    p_team_id, p_form, trim(p_questions -> 0 ->> 'body'), nullif(trim(coalesce(p_context, '')), ''),
    p_deadline, p_parent_round_id, me, p_majority, p_quorum_percent, anon
  )
  returning id into new_id;

  for q in select * from jsonb_array_elements(p_questions) loop
    select coalesce(array_agg(distinct t::uuid order by t::uuid), '{}') into q_targets
    from jsonb_array_elements_text(coalesce(q -> 'targets', '[]'::jsonb)) as x(t);
    q_starter := coalesce((q ->> 'asks_starter')::boolean, false);

    if exists (
      select 1 from unnest(q_targets) as t(id)
      where not exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.user_id = t.id)
    ) then
      raise exception 'targets must be team members' using errcode = 'P0001', hint = 'invalid_target';
    end if;
    if p_form = 'question' and (q_targets = '{}' or me = any (q_targets) or q_starter) then
      raise exception 'a question goes to selected other people' using errcode = 'P0001', hint = 'invalid_target';
    end if;
    if p_form = 'vote' and q_targets <> '{}' then
      raise exception 'the whole team votes' using errcode = 'P0001', hint = 'invalid_target';
    end if;
    -- A poll, and every anonymous round, puts every question to the same people.
    if p_form = 'poll' or anon then
      if pos = 0 then
        first_targets := q_targets;
        first_starter := q_starter;
      elsif q_targets <> first_targets or q_starter <> first_starter then
        raise exception 'every question goes to the same people' using errcode = 'P0001',
          hint = case when anon then 'anonymous_same_people' else 'invalid_target' end;
      end if;
    end if;

    q_type := case p_form
      when 'vote' then 'vote'
      when 'poll' then coalesce(q ->> 'answer_type', 'text')
      else 'text'
    end::public.answer_type;
    if p_form = 'poll' and q_type in ('text', 'vote') then
      raise exception 'a poll needs choices' using errcode = 'P0001', hint = 'invalid_options';
    end if;
    q_options := case q_type
      when 'vote' then array['Ja', 'Nein', 'Enthaltung']
      when 'yes_no' then array['Ja', 'Nein']
      when 'scale' then array['1', '2', '3', '4', '5']
      when 'text' then '{}'::text[]
      else coalesce((
        select array_agg(trim(o) order by ord)
        from jsonb_array_elements_text(coalesce(q -> 'options', '[]'::jsonb)) with ordinality as x(o, ord)
      ), '{}')
    end;
    if q_type in ('single', 'multiple') and (
      cardinality(q_options) not between 2 and 10
      or (select count(distinct lower(o)) from unnest(q_options) o) <> cardinality(q_options)
      or exists (select 1 from unnest(q_options) o where char_length(o) not between 1 and 100)
    ) then
      raise exception 'between 2 and 10 different options' using errcode = 'P0001', hint = 'invalid_options';
    end if;

    insert into public.round_questions (round_id, position, body, asks_starter, answer_type, options)
    values (new_id, pos, trim(q ->> 'body'), q_starter, q_type, q_options)
    returning id into q_id;
    insert into public.round_question_targets (question_id, user_id)
    select q_id, t.id from unnest(q_targets) as t(id);

    -- Fixed list of the people asked. A vote: the whole team without guests, the starter included.
    insert into public.round_question_asked (question_id, user_id)
    select q_id, tm.user_id
    from public.team_members tm
    where tm.team_id = p_team_id
      and case
        when p_form = 'vote' then not exists (
          select 1 from public.teams t
          join public.organization_members om on om.organization_id = t.organization_id
          where t.id = p_team_id and om.user_id = tm.user_id and om.role::text = 'guest'
        )
        when tm.user_id = me then q_starter or me = any (q_targets)
        else q_targets = '{}' or tm.user_id = any (q_targets)
      end;
    get diagnostics asked = row_count;
    -- An exchange may have questions nobody else can answer yet (as before); a poll needs somebody.
    if asked = 0 and p_form <> 'exchange' then
      raise exception 'nobody is asked' using errcode = 'P0001', hint = 'invalid_target';
    end if;
    update public.round_questions set asked_count = asked where id = q_id;
    pos := pos + 1;
  end loop;

  select count(distinct a.user_id) into round_asked
  from public.round_question_asked a
  join public.round_questions rq on rq.id = a.question_id
  where rq.round_id = new_id;
  -- Anonymous only from 5 people asked (5 eligible voters in a vote).
  if anon and round_asked < public.anonymity_threshold() then
    raise exception 'anonymous needs at least 5 people asked' using errcode = 'P0001', hint = 'too_few_for_anonymous';
  end if;

  update public.rounds
  set question = public.round_safe_title(new_id),
      asked_count = round_asked
  where id = new_id;
  return new_id;
end;
$$;

revoke execute on function public.create_round(
  uuid, public.round_form, jsonb, timestamptz, text, uuid, public.majority_rule, integer, boolean
) from public, anon;
grant execute on function public.create_round(
  uuid, public.round_form, jsonb, timestamptz, text, uuid, public.majority_rule, integer, boolean
) to authenticated;

-- The old entry point keeps working (exchange with names).
create or replace function public.create_exchange(
  p_team_id uuid,
  p_questions jsonb,
  p_deadline timestamptz default null,
  p_context text default null,
  p_parent_round_id uuid default null
)
returns uuid
language sql security definer
set search_path = ''
as $$
  select public.create_round(p_team_id, 'exchange', p_questions, p_deadline, p_context, p_parent_round_id);
$$;

-- is_anonymous never changes after the start.
create or replace function public.guard_round_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_anonymous := old.is_anonymous;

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

-- ---------------------------------------------------------------------------
-- Closing: freeze numbers, hide them below the thresholds
-- ---------------------------------------------------------------------------
create or replace function public.freeze_round_result()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  votes integer[];
  participants integer;
  min_group integer := public.anonymity_threshold();
begin
  if not (old.status = 'open' and new.status = 'closed') or new.asked_count is null then
    return new;
  end if;

  update public.round_questions q
  set answered_count = (select count(*) from public.response_answers ra where ra.question_id = q.id),
      option_counts = case when q.answer_type <> 'text' then (
        select array_agg(
          (select count(*)::int from public.response_answers ra where ra.question_id = q.id and i = any (ra.choice))
          order by i
        )
        from generate_series(0, cardinality(q.options) - 1) i
      ) end
  where q.round_id = new.id;

  select count(distinct ra.response_id) into participants
  from public.response_answers ra
  join public.responses resp on resp.id = ra.response_id
  where resp.round_id = new.id;

  if new.form = 'vote' then
    select option_counts into votes from public.round_questions where round_id = new.id;
  end if;

  update public.rounds
  set answered_count = participants,
      vote_accepted = case
        when new.form <> 'vote' then null
        -- Anonymous votes also need 5 participants.
        when new.is_anonymous and participants < min_group then false
        else public.vote_is_accepted(votes[1], votes[2], votes[3], new.asked_count, new.majority, new.quorum_percent)
      end
  where id = new.id;

  -- Anonymous: no counts below the thresholds (round and question).
  if new.is_anonymous then
    update public.round_questions q
    set option_counts = null
    where q.round_id = new.id and (participants < min_group or q.answered_count < min_group);
  end if;
  return new;
end;
$$;

-- Runs after freeze_round_result (triggers fire in name order): moves the answers of an anonymous
-- round out of reach of their authors and deletes the link to people.
create function public.anonymize_round()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not (old.status = 'open' and new.status = 'closed' and new.is_anonymous) then
    return new;
  end if;

  insert into public.anonymous_answers (question_id, source_id, body, choice, comment)
  select x.question_id,
         'A' || lpad(x.n::text, greatest(2, length(x.n::text)), '0'),
         x.body, x.choice, x.comment
  from (
    select ra.question_id, ra.body, ra.choice, ra.comment,
           row_number() over (partition by ra.question_id order by gen_random_uuid()) as n
    from public.response_answers ra
    join public.responses resp on resp.id = ra.response_id
    where resp.round_id = new.id
  ) x;

  delete from public.responses where round_id = new.id;
  delete from public.analysis_jobs where round_id = new.id and kind = 'transcribe';
  return new;
end;
$$;
revoke execute on function public.anonymize_round() from public, anon, authenticated;

create trigger round_anonymize
  after update of status on public.rounds
  for each row execute function public.anonymize_round();

-- Analysis: an anonymous exchange only from 5 participants (counted before anonymize_round runs).
create or replace function public.enqueue_analysis()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.status = 'open' and new.status = 'closed' and new.form = 'exchange'
     and exists (select 1 from public.responses where round_id = new.id)
     and (not new.is_anonymous
          or (select count(*) from public.responses where round_id = new.id) >= public.anonymity_threshold())
     and not exists (select 1 from public.analysis_jobs where round_id = new.id and kind = 'analyze') then
    insert into public.analysis_jobs (kind, round_id, created_by)
    values ('analyze', new.id, new.created_by);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Decisions: none below the threshold, path remembers "anonymous"
-- ---------------------------------------------------------------------------
create or replace function public.decide_round(
  p_round_id uuid,
  p_body text,
  p_rationale text,
  p_cluster_refs integer[] default '{}'::integer[]
)
returns public.decisions
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.rounds;
  d public.decisions;
  proposal text;
  votes integer[];
begin
  select * into r from public.rounds where id = p_round_id for update;
  if not found or not public.can_see_round(p_round_id) then
    raise exception 'round not found' using errcode = 'P0002';
  end if;
  if public.is_guest_for_team(r.team_id)
     or not (r.created_by = (select auth.uid()) or public.is_team_lead(r.team_id)) then
    raise exception 'only the round creator or team lead can decide' using errcode = '42501';
  end if;
  if not public.can_see_decision(p_round_id) then
    raise exception 'only people who see every question can decide' using errcode = '42501', hint = 'hidden_questions';
  end if;
  if r.form = 'question' then
    raise exception 'a question has no decision' using errcode = 'P0001', hint = 'no_decision';
  end if;
  if r.status = 'open' then
    raise exception 'round is still open' using errcode = 'P0001', hint = 'round_open';
  end if;
  if r.status = 'decided' then
    raise exception 'round is already decided' using errcode = 'P0001', hint = 'already_decided';
  end if;
  if r.is_anonymous and coalesce(r.answered_count, 0) < public.anonymity_threshold() then
    raise exception 'too few participants in an anonymous round' using errcode = 'P0001', hint = 'below_threshold';
  end if;

  proposal := trim(p_body);
  if r.form = 'vote' then
    if r.vote_accepted is not true then
      raise exception 'the proposal was not accepted' using errcode = 'P0001', hint = 'vote_not_accepted';
    end if;
    select q.body, q.option_counts into proposal, votes from public.round_questions q where q.round_id = r.id;
  end if;

  insert into public.decisions (
    round_id, team_id, body, rationale, cluster_refs, decided_by,
    path, asked_count, answered_count, votes_yes, votes_no, votes_abstain, majority, quorum_percent, is_anonymous
  )
  values (
    r.id, r.team_id, proposal, trim(p_rationale),
    case when r.form = 'exchange' then coalesce(p_cluster_refs, '{}') else '{}' end, (select auth.uid()),
    -- Rounds from before step 10a have no stored numbers: the path stays "not recorded".
    case when r.asked_count is not null then r.form end,
    r.asked_count, r.answered_count, votes[1], votes[2], votes[3], r.majority, r.quorum_percent,
    case when r.asked_count is not null then r.is_anonymous end
  )
  returning * into d;
  update public.rounds set status = 'decided' where id = r.id;
  insert into public.decision_reads (decision_id, user_id) values (d.id, (select auth.uid()));
  return d;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clarifications in anonymous rounds: no name and only the day for the starter
-- ---------------------------------------------------------------------------
create or replace view public.round_clarifications_public with (security_invoker = false) as
  select c.id,
         c.round_id,
         c.question_id,
         c.body,
         c.answer,
         c.answered_at,
         case when ro.is_anonymous and c.author_id <> (select auth.uid())
           then date_trunc('day', c.created_at) else c.created_at end as created_at,
         c.author_id = (select auth.uid()) as is_own,
         case when ro.is_anonymous then null else p.display_name end as author_name
  from public.round_clarifications c
  join public.rounds ro on ro.id = c.round_id
  left join public.profiles p on p.id = c.author_id
  where public.is_team_member(ro.team_id)
    and (c.author_id = (select auth.uid()) or ro.created_by = (select auth.uid()));
