-- A decision may quote every question of its round (ADR 014). Its text is free, so the database cannot
-- tell which question a sentence is about. Therefore:
--   - Only people who see every question of the round see its decision, everywhere: table, Realtime,
--     knowledge store, read receipts and notifications. Only they may write one.
--   - A targeted question stays targeted, even after the accounts of all its targets were deleted.
-- Rounds whose questions all go to the whole team do not change. Compatible with the app version before.

-- ---------------------------------------------------------------------------
-- Targeted questions stay targeted
-- ---------------------------------------------------------------------------
-- Targets disappear with their account. Without this column, no targets meant "for everyone".
alter table public.round_questions add column targeted boolean not null default false;

update public.round_questions q
set targeted = true
where exists (select 1 from public.round_question_targets t where t.question_id = q.id)
   or exists (select 1 from public.rounds r where r.id = q.round_id and r.form = 'question');

create function public.mark_question_targeted()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.round_questions set targeted = true where id = new.question_id and not targeted;
  return new;
end;
$$;
revoke execute on function public.mark_question_targeted() from public, anon, authenticated;
create trigger mark_question_targeted
  after insert on public.round_question_targets
  for each row execute function public.mark_question_targeted();

create or replace function public.can_see_question(p_question_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.round_questions q
    join public.rounds r on r.id = q.round_id
    where q.id = p_question_id
      and public.is_team_member(r.team_id)
      and (
        r.created_by = (select auth.uid())
        or not q.targeted
        or exists (select 1 from public.round_question_targets t where t.question_id = q.id and t.user_id = (select auth.uid()))
      )
  );
$$;

-- Same function as before; the rule for older rounds uses the new column.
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
          or (not q.targeted and r.created_by is distinct from (select auth.uid()))
      end
  );
$$;

-- ---------------------------------------------------------------------------
-- Who sees a decision: one rule for every way to read it
-- ---------------------------------------------------------------------------
-- For any person, so read receipts and notifications use the same rule. Not callable by clients.
create function public.decision_visible_to(p_round_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.rounds r
    join public.team_members tm on tm.team_id = r.team_id and tm.user_id = p_user_id
    where r.id = p_round_id
      and (
        r.created_by = p_user_id
        or not exists (
          select 1 from public.round_questions q
          where q.round_id = r.id
            and q.targeted
            and not exists (
              select 1 from public.round_question_targets t where t.question_id = q.id and t.user_id = p_user_id
            )
        )
      )
  );
$$;
revoke execute on function public.decision_visible_to(uuid, uuid) from public, anon, authenticated;

create function public.can_see_decision(p_round_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.decision_visible_to(p_round_id, (select auth.uid()));
$$;
revoke execute on function public.can_see_decision(uuid) from public, anon;
grant execute on function public.can_see_decision(uuid) to authenticated;

-- Table and Realtime
drop policy "decisions_select" on public.decisions;
create policy "decisions_select" on public.decisions for select to authenticated
  using (public.can_see_decision(round_id));

-- Knowledge store: latest items, full text, meaning and the answer from AsyncMeet
create or replace function public.can_see_knowledge(p_kind public.knowledge_kind, p_round_id uuid, p_question_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    -- summary or cluster of one question: whoever may see that question
    when p_question_id is not null then public.can_see_question(p_question_id)
    -- decisions: like the decisions table
    when p_kind = 'decision' then public.can_see_decision(p_round_id)
    -- older maps without questions: like the analyses table
    else public.can_see_round(p_round_id) and not public.round_has_hidden_questions(p_round_id)
  end;
$$;

-- Read receipts
drop policy "decision_reads_insert_own" on public.decision_reads;
create policy "decision_reads_insert_own" on public.decision_reads for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.decisions d where d.id = decision_id and public.can_see_decision(d.round_id))
  );

-- How many people who may see the decision have confirmed reading, out of how many. Numbers only.
create or replace function public.decision_read_count(p_decision_id uuid)
returns table (read_count integer, member_count integer)
language sql stable security definer set search_path = ''
as $$
  select
    (count(*) filter (where exists (
      select 1 from public.decision_reads dr where dr.decision_id = d.id and dr.user_id = tm.user_id
    )))::int,
    count(*)::int
  from public.decisions d
  join public.team_members tm on tm.team_id = d.team_id
  where d.id = p_decision_id
    and public.can_see_decision(d.round_id)
    and public.decision_visible_to(d.round_id, tm.user_id)
  group by d.id;
$$;

-- ---------------------------------------------------------------------------
-- Who may decide or dictate: like before, and only people who see every question.
-- Otherwise a team lead could write a decision they cannot read afterwards.
-- ---------------------------------------------------------------------------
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
        and public.can_see_decision(r.id)
        and not public.is_guest_for_team(r.team_id)
        and (r.created_by = (select auth.uid()) or public.is_team_lead(r.team_id))
    )
  );

-- Same function as before, with the check for hidden questions.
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
-- Notifications: the text of a decision only goes to people who may see it.
-- ---------------------------------------------------------------------------
create or replace function public.on_decision_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, new.team_id, 'decision', 'Neuer Beschluss: ' || new.body, null,
                        '/app/runden/' || new.round_id || '#beschluss', new.id)
  from public.team_members m
  where m.team_id = new.team_id and m.user_id is distinct from new.decided_by
    and public.decision_visible_to(new.round_id, m.user_id);
  return new;
end;
$$;

-- Also hides notifications that were already sent. The subquery follows decisions_select.
drop policy "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications for select to authenticated
  using (
    user_id = (select auth.uid())
    and (kind <> 'decision' or exists (select 1 from public.decisions d where d.id = ref_id))
  );
