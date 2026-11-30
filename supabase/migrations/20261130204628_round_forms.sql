-- Step 10, part 2 (ADR 014): four forms, all with names. Anonymous rounds follow later.
--   question: ask selected people, they and the starter see the answers right away
--   exchange: open answers with a summary (as before)
--   poll:     choices that the database counts
--   vote:     one proposal, yes, no or abstain, with a majority rule and a quorum
-- Who is asked is stored at the start, results are frozen on closing. Decisions show how they were made.
-- Existing rounds stay exchanges without stored numbers. Compatible with the app version before this step.

create type public.round_form as enum ('question', 'exchange', 'poll', 'vote');
create type public.answer_type as enum ('text', 'yes_no', 'single', 'multiple', 'scale', 'vote');
create type public.majority_rule as enum ('simple', 'two_thirds', 'unanimous');

alter table public.rounds
  add column form public.round_form not null default 'exchange',
  add column majority public.majority_rule,
  add column quorum_percent integer check (quorum_percent between 1 and 100),
  -- People asked at the start; null for rounds from before this step.
  add column asked_count integer,
  -- Frozen on closing.
  add column answered_count integer,
  add column vote_accepted boolean,
  add constraint rounds_vote_rules check (
    (form = 'vote') = (majority is not null) and (form = 'vote') = (quorum_percent is not null)
  );

alter table public.round_questions
  add column answer_type public.answer_type not null default 'text',
  add column options text[] not null default '{}',
  add column asked_count integer,
  -- Frozen on closing: people who answered, and how often each option was chosen.
  add column answered_count integer,
  add column option_counts integer[];

alter table public.response_answers
  -- Positions of the chosen options, starting at 0. body then holds their labels.
  add column choice integer[],
  add column comment text check (char_length(comment) between 1 and 2000);

-- Who a question was put to, stored at the start. Joining the team later changes nothing.
create table public.round_question_asked (
  question_id uuid not null references public.round_questions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (question_id, user_id)
);
create index round_question_asked_user_idx on public.round_question_asked (user_id);
alter table public.round_question_asked enable row level security;
revoke all on public.round_question_asked from anon, authenticated;
grant select on public.round_question_asked to authenticated;
create policy "round_question_asked_select" on public.round_question_asked for select to authenticated
  using (public.can_see_question(question_id));

-- Is this question addressed to me? Stored list if there is one, else the rule from before this step.
create or replace function public.question_is_for_me(p_question_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.round_questions q
    join public.rounds r on r.id = q.round_id
    where q.id = p_question_id
      and case
        when q.asked_count is not null then exists (
          select 1 from public.round_question_asked a
          where a.question_id = q.id and a.user_id = (select auth.uid())
        )
        else
          exists (select 1 from public.round_question_targets t where t.question_id = q.id and t.user_id = (select auth.uid()))
          or (r.created_by = (select auth.uid()) and q.asks_starter)
          or (
            not exists (select 1 from public.round_question_targets t where t.question_id = q.id)
            and r.created_by is distinct from (select auth.uid())
          )
      end
  );
$$;

-- ---------------------------------------------------------------------------
-- Start a round of any form
-- ---------------------------------------------------------------------------
-- p_questions: [{ "body", "targets": [user id], "asks_starter", "answer_type", "options": [text] }]
create function public.create_round(
  p_team_id uuid,
  p_form public.round_form,
  p_questions jsonb,
  p_deadline timestamptz default null,
  p_context text default null,
  p_parent_round_id uuid default null,
  p_majority public.majority_rule default null,
  p_quorum_percent integer default null
)
returns uuid
language plpgsql security definer set search_path = ''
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

  insert into public.rounds
    (team_id, form, question, context, deadline, parent_round_id, created_by, majority, quorum_percent)
  values (
    p_team_id, p_form, trim(p_questions -> 0 ->> 'body'), nullif(trim(coalesce(p_context, '')), ''),
    p_deadline, p_parent_round_id, me, p_majority, p_quorum_percent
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
    -- A poll puts every question to the same people.
    if p_form = 'poll' then
      if pos = 0 then
        first_targets := q_targets;
        first_starter := q_starter;
      elsif q_targets <> first_targets or q_starter <> first_starter then
        raise exception 'a poll asks the same people everything' using errcode = 'P0001', hint = 'invalid_target';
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

  update public.rounds
  set question = public.round_safe_title(new_id),
      asked_count = (
        select count(distinct a.user_id) from public.round_question_asked a
        join public.round_questions rq on rq.id = a.question_id
        where rq.round_id = new_id
      )
  where id = new_id;
  return new_id;
end;
$$;
revoke execute on function public.create_round(
  uuid, public.round_form, jsonb, timestamptz, text, uuid, public.majority_rule, integer
) from public, anon;
grant execute on function public.create_round(
  uuid, public.round_form, jsonb, timestamptz, text, uuid, public.majority_rule, integer
) to authenticated;

-- Kept for the previous app version, the simulation and the tests.
create or replace function public.create_exchange(
  p_team_id uuid,
  p_questions jsonb,
  p_deadline timestamptz default null,
  p_context text default null,
  p_parent_round_id uuid default null
)
returns uuid
language sql security definer set search_path = ''
as $$
  select public.create_round(p_team_id, 'exchange', p_questions, p_deadline, p_context, p_parent_round_id);
$$;

-- ---------------------------------------------------------------------------
-- Answer
-- ---------------------------------------------------------------------------
-- p_answers: [{ "question_id", "body" }] for text, [{ "question_id", "choice": [0], "comment" }] for choices.
-- Answers left out or empty are removed.
create or replace function public.save_answers(p_round_id uuid, p_answers jsonb, p_source public.response_source default 'text')
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r public.rounds;
  resp public.responses;
  a record;
  clean jsonb := '[]'::jsonb;
  picked integer[];
  answer_text text;
  full_text text;
begin
  -- The lock lets closing wait for answers being saved, so no answer is missing from the frozen result.
  select * into r from public.rounds where id = p_round_id for share;
  if not found or not public.is_team_member(r.team_id) then
    raise exception 'round not found' using errcode = 'P0002';
  end if;
  if r.status <> 'open' or r.deadline <= clock_timestamp() then
    raise exception 'round is closed' using errcode = 'P0001', hint = 'round_closed';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then
    raise exception 'answers must be a list' using errcode = 'P0001', hint = 'invalid_answers';
  end if;
  if (select count(*) <> count(distinct e ->> 'question_id') from jsonb_array_elements(p_answers) e) then
    raise exception 'one answer per question' using errcode = 'P0001', hint = 'invalid_answers';
  end if;

  for a in
    select e.value as given, q.id as question_id, q.answer_type, q.options
    from jsonb_array_elements(p_answers) e
    left join public.round_questions q
      on q.id = (e.value ->> 'question_id')::uuid and q.round_id = p_round_id
  loop
    if a.question_id is null or not public.question_is_for_me(a.question_id) then
      raise exception 'question is not addressed to you' using errcode = 'P0001', hint = 'invalid_question';
    end if;
    picked := null;
    if a.answer_type = 'text' then
      answer_text := left(trim(coalesce(a.given ->> 'body', '')), 10000);
    else
      if jsonb_typeof(coalesce(a.given -> 'choice', '[]'::jsonb)) <> 'array' then
        raise exception 'choice must be a list' using errcode = 'P0001', hint = 'invalid_choice';
      end if;
      select coalesce(array_agg(distinct c::integer order by c::integer), '{}') into picked
      from jsonb_array_elements_text(coalesce(a.given -> 'choice', '[]'::jsonb)) as x(c);
      if exists (select 1 from unnest(picked) c where c not between 0 and cardinality(a.options) - 1)
         or (a.answer_type <> 'multiple' and cardinality(picked) > 1) then
        raise exception 'choice does not match the options' using errcode = 'P0001', hint = 'invalid_choice';
      end if;
      select coalesce(string_agg(a.options[c + 1], ', ' order by c), '') into answer_text from unnest(picked) c;
    end if;
    if answer_text <> '' then
      clean := clean || jsonb_build_object(
        'question_id', a.question_id,
        'body', answer_text,
        'choice', to_jsonb(picked),
        'comment', case when a.answer_type <> 'text' then nullif(left(trim(coalesce(a.given ->> 'comment', '')), 2000), '') end
      );
    end if;
  end loop;

  -- Full text in question order, kept on responses for older views.
  select string_agg(q.body || E'\n' || x.body, E'\n\n' order by q.position)
  into full_text
  from jsonb_to_recordset(clean) as x(question_id uuid, body text)
  join public.round_questions q on q.id = x.question_id;

  if full_text is null then
    delete from public.responses where round_id = p_round_id and author_id = (select auth.uid());
    return null;
  end if;

  insert into public.responses (round_id, author_id, body, source)
  values (p_round_id, (select auth.uid()), left(full_text, 10000), p_source)
  on conflict (round_id, author_id) do update set body = excluded.body, source = excluded.source, updated_at = now()
  returning * into resp;

  delete from public.response_answers ra
  where ra.response_id = resp.id
    and ra.question_id not in (select x.question_id from jsonb_to_recordset(clean) as x(question_id uuid));

  insert into public.response_answers (response_id, question_id, body, choice, comment)
  select resp.id, x.question_id, x.body, x.choice, x.comment
  from jsonb_to_recordset(clean) as x(question_id uuid, body text, choice integer[], comment text)
  on conflict (response_id, question_id) do update
    set body = excluded.body, choice = excluded.choice, comment = excluded.comment, updated_at = now();

  return resp.pseudonym;
end;
$$;

-- Answers of a "question" are visible to the people involved right away, all others after closing.
create or replace view public.round_answers with (security_invoker = false) as
select
  ra.id,
  q.round_id,
  ra.question_id,
  resp.pseudonym,
  resp.source,
  ra.body,
  ra.updated_at,
  (resp.author_id = (select auth.uid())) as is_own,
  p.display_name as author_name,
  ra.choice,
  ra.comment
from public.response_answers ra
join public.responses resp on resp.id = ra.response_id
join public.round_questions q on q.id = ra.question_id
join public.rounds ro on ro.id = q.round_id
left join public.profiles p on p.id = resp.author_id
where public.can_see_question(q.id)
  and (ro.status <> 'open' or ro.form = 'question' or resp.author_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Close: freeze the numbers
-- ---------------------------------------------------------------------------
-- The result of a vote. Abstentions count towards the quorum, not towards the majority.
create function public.vote_is_accepted(
  p_yes integer, p_no integer, p_abstain integer, p_asked integer,
  p_majority public.majority_rule, p_quorum_percent integer
)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_asked > 0
    and (p_yes + p_no + p_abstain) * 100 >= p_quorum_percent * p_asked
    and p_yes > 0
    and case p_majority
      when 'simple' then p_yes > p_no
      when 'two_thirds' then p_yes * 3 >= (p_yes + p_no) * 2
      when 'unanimous' then p_no = 0
    end;
$$;
revoke execute on function public.vote_is_accepted(integer, integer, integer, integer, public.majority_rule, integer)
  from public, anon, authenticated;

create function public.freeze_round_result()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  votes integer[];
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

  if new.form = 'vote' then
    select option_counts into votes from public.round_questions where round_id = new.id;
  end if;
  update public.rounds
  set answered_count = (
        select count(distinct ra.response_id) from public.response_answers ra
        join public.responses resp on resp.id = ra.response_id
        where resp.round_id = new.id
      ),
      vote_accepted = case when new.form = 'vote' then
        public.vote_is_accepted(votes[1], votes[2], votes[3], new.asked_count, new.majority, new.quorum_percent)
      end
  where id = new.id;
  return new;
end;
$$;
revoke execute on function public.freeze_round_result() from public, anon, authenticated;
create trigger freeze_round_result
  after update of status on public.rounds
  for each row execute function public.freeze_round_result();

-- Only an exchange is summarised by AsyncMeet. Polls and votes are counted, questions are answered directly.
create or replace function public.enqueue_analysis()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'open' and new.status = 'closed' and new.form = 'exchange'
     and exists (select 1 from public.responses where round_id = new.id)
     and not exists (select 1 from public.analysis_jobs where round_id = new.id and kind = 'analyze') then
    insert into public.analysis_jobs (kind, round_id, created_by)
    values ('analyze', new.id, new.created_by);
  end if;
  return new;
end;
$$;

-- Spoken answers only where answers are text.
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
    and exists (select 1 from public.rounds r where r.id = round_id and r.form in ('question', 'exchange'))
  );

drop policy "jobs_insert_transcribe_decision" on public.analysis_jobs;
create policy "jobs_insert_transcribe_decision" on public.analysis_jobs for insert to authenticated
  with check (
    kind = 'transcribe'
    and status = 'pending'
    and attempts = 0
    and team_id is null
    and created_by = (select auth.uid())
    and payload ->> 'purpose' = 'decision'
    and payload ->> 'path' like (select auth.uid())::text || '/%'
    and exists (
      select 1 from public.rounds r
      where r.id = round_id
        and r.status = 'closed'
        and r.form in ('exchange', 'poll')
        and not exists (select 1 from public.decisions d where d.round_id = r.id)
        and public.can_see_round(r.id)
        and not public.is_guest_for_team(r.team_id)
        and (r.created_by = (select auth.uid()) or public.is_team_lead(r.team_id))
    )
  );

-- ---------------------------------------------------------------------------
-- Decide: how the decision was made is stored with it and never changes
-- ---------------------------------------------------------------------------
alter table public.decisions
  -- null: decision from before this step ("nicht erfasst")
  add column path public.round_form check (path <> 'question'),
  add column asked_count integer,
  add column answered_count integer,
  add column votes_yes integer,
  add column votes_no integer,
  add column votes_abstain integer,
  add column majority public.majority_rule,
  add column quorum_percent integer;

-- An exchange or poll: the starter or a team lead decides. A vote: the team has decided, they only add
-- the rationale. The text stays exactly as it was voted on, a rejected proposal cannot become a decision.
create or replace function public.decide_round(p_round_id uuid, p_body text, p_rationale text, p_cluster_refs integer[] default '{}')
returns public.decisions
language plpgsql security definer set search_path = ''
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
  if r.form = 'question' then
    raise exception 'a question has no decision' using errcode = 'P0001', hint = 'no_decision';
  end if;
  if r.status = 'open' then
    raise exception 'round is still open' using errcode = 'P0001', hint = 'round_open';
  end if;
  if r.status = 'decided' then
    raise exception 'round is already decided' using errcode = 'P0001', hint = 'already_decided';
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
    path, asked_count, answered_count, votes_yes, votes_no, votes_abstain, majority, quorum_percent
  )
  values (
    r.id, r.team_id, proposal, trim(p_rationale),
    case when r.form = 'exchange' then coalesce(p_cluster_refs, '{}') else '{}' end, (select auth.uid()),
    -- Rounds from before this step have no stored numbers: the path stays "not recorded".
    case when r.asked_count is not null then r.form end,
    r.asked_count, r.answered_count, votes[1], votes[2], votes[3], r.majority, r.quorum_percent
  )
  returning * into d;
  update public.rounds set status = 'decided' where id = r.id;
  insert into public.decision_reads (decision_id, user_id) values (d.id, (select auth.uid()));
  return d;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading for lists and the round page
-- ---------------------------------------------------------------------------
-- People who answered, never who. Counts saved answers, frozen after closing.
create or replace function public.round_response_count(p_round_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select coalesce(r.answered_count, (
      select count(distinct ra.response_id)::int
      from public.response_answers ra
      join public.responses resp on resp.id = ra.response_id
      where resp.round_id = r.id
    ))
    from public.rounds r
    where r.id = p_round_id and public.can_see_round(r.id)
  ), 0);
$$;

-- Participation for a list of rounds. asked is null for rounds from before this step.
create function public.round_participation(p_round_ids uuid[])
returns table (round_id uuid, answered integer, asked integer)
language sql stable security definer set search_path = ''
as $$
  select r.id, public.round_response_count(r.id), r.asked_count
  from public.rounds r
  where r.id = any (p_round_ids) and public.can_see_round(r.id);
$$;
revoke execute on function public.round_participation(uuid[]) from public, anon;
grant execute on function public.round_participation(uuid[]) to authenticated;

-- Open rounds that wait for my first answer: only those with a question addressed to me.
create function public.my_waiting_rounds()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select r.id from public.rounds r
  where r.status = 'open'
    and public.can_see_round(r.id)
    and not exists (select 1 from public.responses x where x.round_id = r.id and x.author_id = (select auth.uid()))
    and exists (select 1 from public.round_questions q where q.round_id = r.id and public.question_is_for_me(q.id));
$$;
revoke execute on function public.my_waiting_rounds() from public, anon;
grant execute on function public.my_waiting_rounds() to authenticated;

-- The steps before a round, nearest first. Runs with the rights of the reader: a hidden step ends the
-- chain, neither its title nor its numbers show up.
create function public.round_steps_before(p_round_id uuid)
returns table (
  id uuid, form public.round_form, question text, asked_count integer, answered_count integer, depth integer
)
language sql stable security invoker set search_path = ''
as $$
  with recursive steps as (
    select p.id, p.form, p.question, p.asked_count, p.answered_count, p.parent_round_id, 1 as depth
    from public.rounds r
    join public.rounds p on p.id = r.parent_round_id
    where r.id = p_round_id
    union all
    select p.id, p.form, p.question, p.asked_count, p.answered_count, p.parent_round_id, s.depth + 1
    from steps s
    join public.rounds p on p.id = s.parent_round_id
    where s.depth < 10
  )
  select s.id, s.form, s.question, s.asked_count, s.answered_count, s.depth from steps s order by s.depth;
$$;
revoke execute on function public.round_steps_before(uuid) from public, anon;
grant execute on function public.round_steps_before(uuid) to authenticated;
