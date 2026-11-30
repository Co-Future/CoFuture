-- Notifications reach only people who may see what they are about. Needs decision_visibility, which
-- brings decision_visible_to() and round_questions.targeted, and must run after it: both replace
-- on_decision_notify().
--   - summary: only people who may see the round. Before, the whole team got it, with the title of
--     a targeted round.
--   - decision: same people as in decision_visibility, but with the title of the round (safe title,
--     ADR 014). A notification is a stored copy, so it must not carry the decision text.
--   - Notifications that are already stored are corrected or removed.

-- Same rules as can_see_round(), which only answers for the person signed in. Triggers need the
-- answer for every recipient. Change can_see_round() or can_see_question() only together with this.
create function public.person_can_see_round(p_user_id uuid, p_round_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.rounds r
    join public.team_members m on m.team_id = r.team_id and m.user_id = p_user_id
    where r.id = p_round_id
      and (
        r.created_by = p_user_id
        or not exists (select 1 from public.round_questions q where q.round_id = r.id)
        or exists (
          select 1 from public.round_questions q
          where q.round_id = r.id
            and (
              not q.targeted
              or exists (select 1 from public.round_question_targets t where t.question_id = q.id and t.user_id = p_user_id)
            )
        )
      )
  );
$$;
-- Internal: it would tell anyone who may see which round.
revoke execute on function public.person_can_see_round(uuid, uuid) from public, anon, authenticated;

-- summary: everyone in the team who may see the round.
create or replace function public.on_analysis_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, ro.team_id, 'summary', 'Zusammenfassung ist da: ' || ro.question, null,
                        '/app/runden/' || ro.id, ro.id)
  from public.rounds ro join public.team_members m on m.team_id = ro.team_id
  where ro.id = new.round_id and public.person_can_see_round(m.user_id, ro.id);
  return new;
end;
$$;

-- decision: everyone in the team who may see the decision, except who wrote it. Never the decision text.
create or replace function public.on_decision_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, ro.team_id, 'decision', 'Neuer Beschluss: ' || ro.question, null,
                        '/app/runden/' || ro.id || '#beschluss', new.id)
  from public.rounds ro join public.team_members m on m.team_id = ro.team_id
  where ro.id = new.round_id
    and m.user_id is distinct from new.decided_by
    and public.decision_visible_to(ro.id, m.user_id);
  return new;
end;
$$;

-- Stored notifications: remove them for people without access, for people who left the team and for
-- deleted rounds. The others keep their read state, decisions get the title of the round.
delete from public.notifications n
where n.kind = 'summary' and not public.person_can_see_round(n.user_id, n.ref_id);

delete from public.notifications n
where n.kind = 'decision'
  and not exists (
    select 1 from public.decisions d
    where d.id = n.ref_id and public.decision_visible_to(d.round_id, n.user_id)
  );

update public.notifications n
set title = left('Neuer Beschluss: ' || ro.question, 300), body = null
from public.decisions d join public.rounds ro on ro.id = d.round_id
where n.kind = 'decision' and d.id = n.ref_id;
