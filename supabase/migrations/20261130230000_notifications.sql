-- Notifications in the app (roadmap "Benachrichtigungen"). E-mail follows later with Resend.
-- Every notification belongs to one person and only that person sees it. Triggers write them, so
-- nothing depends on the app remembering to. Texts carry only what the person may see anyway
-- (list titles are safe titles, ADR 014), never who answered.
--   round     a new round asks you something
--   deadline  a round you have not answered closes within 24 hours (pg_cron)
--   summary   AsyncMeet has summarised an exchange of your team
--   decision  a new decision in your team
--   reply     a new reply to your question in the Rückkanal (also anonymous ones)
--   briefing  a new briefing in your team
--   clarification  your follow-up question in a round was answered

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  kind text not null check (kind in ('round', 'deadline', 'summary', 'decision', 'reply', 'briefing', 'clarification')),
  title text not null check (char_length(title) between 1 and 300),
  body text check (char_length(body) <= 500),
  link text not null check (link like '/app%'),
  -- What it is about (round, decision, reply …); with kind it prevents duplicates.
  ref_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, kind, ref_id)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy notifications_select on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

-- Marks your notifications as read: the given ones, or all.
create function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  update public.notifications
  set read_at = now()
  where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- Shared insert, ignores duplicates.
create function public.notify(
  p_user_id uuid, p_team_id uuid, p_kind text, p_title text, p_body text, p_link text, p_ref_id uuid
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, team_id, kind, title, body, link, ref_id)
  values (p_user_id, p_team_id, p_kind, left(p_title, 300), left(p_body, 500), p_link, p_ref_id)
  on conflict (user_id, kind, ref_id) do nothing;
$$;
revoke execute on function public.notify(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;

create function public.form_label(p_form public.round_form)
returns text
language sql immutable set search_path = ''
as $$
  select case p_form
    when 'question' then 'Neue Frage'
    when 'poll' then 'Neue Abfrage'
    when 'vote' then 'Neue Abstimmung'
    else 'Neuer Austausch'
  end;
$$;

-- round: whoever is asked, once per round, not the person who started it.
create function public.on_round_asked_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  select ro.id, ro.team_id, ro.question, ro.form, ro.created_by, ro.deadline into r
  from public.round_questions q join public.rounds ro on ro.id = q.round_id
  where q.id = new.question_id;
  if found and new.user_id is distinct from r.created_by then
    perform public.notify(
      new.user_id, r.team_id, 'round', public.form_label(r.form) || ': ' || r.question,
      case when r.deadline is not null then 'Frist: ' || to_char(r.deadline at time zone 'Europe/Berlin', 'DD.MM.YYYY, HH24:MI') || ' Uhr' end,
      '/app/runden/' || r.id, r.id);
  end if;
  return new;
end;
$$;
create trigger round_question_asked_notify
  after insert on public.round_question_asked
  for each row execute function public.on_round_asked_notify();

-- summary: everyone in the team who may see the round, when AsyncMeet's summary is there.
create function public.on_analysis_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, ro.team_id, 'summary', 'Zusammenfassung ist da: ' || ro.question, null,
                        '/app/runden/' || ro.id, ro.id)
  from public.rounds ro join public.team_members m on m.team_id = ro.team_id
  where ro.id = new.round_id;
  return new;
end;
$$;
create trigger analyses_notify
  after insert on public.analyses
  for each row execute function public.on_analysis_notify();

-- decision: the team, except who wrote it.
create function public.on_decision_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, new.team_id, 'decision', 'Neuer Beschluss: ' || new.body, null,
                        '/app/runden/' || new.round_id || '#beschluss', new.id)
  from public.team_members m
  where m.team_id = new.team_id and m.user_id is distinct from new.decided_by;
  return new;
end;
$$;
create trigger decisions_notify
  after insert on public.decisions
  for each row execute function public.on_decision_notify();

-- reply: the person who wrote the thread, unless they replied themselves. Works for anonymous threads,
-- because only the owner sees their notification.
create function public.on_feedback_reply_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(o.user_id, t.team_id, 'reply', 'Neue Antwort auf deinen Beitrag im Rückkanal', left(new.body, 200),
                        '/app/teams/' || t.team_id || '/rueckkanal?filter=alle#beitrag-' || t.id, new.id)
  from public.feedback_threads t join public.feedback_owners o on o.thread_id = t.id
  where t.id = new.thread_id and o.user_id is distinct from new.author_id;
  return new;
end;
$$;
create trigger feedback_replies_notify
  after insert on public.feedback_replies
  for each row execute function public.on_feedback_reply_notify();

-- briefing: the team, except who wrote it.
create function public.on_briefing_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify(m.user_id, new.team_id, 'briefing', 'Neues Briefing: ' || new.title, null,
                        '/app/teams/' || new.team_id || '/rueckkanal#briefing-' || new.id, new.id)
  from public.team_members m
  where m.team_id = new.team_id and m.user_id is distinct from new.author_id;
  return new;
end;
$$;
create trigger feedback_briefings_notify
  after insert on public.feedback_briefings
  for each row execute function public.on_briefing_notify();

-- clarification: the person who asked, once it is answered.
create function public.on_clarification_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.answer is not null and old.answer is null then
    perform public.notify(new.author_id, ro.team_id, 'clarification', 'Deine Rückfrage wurde beantwortet: ' || ro.question,
                          left(new.answer, 200), '/app/runden/' || ro.id, new.id)
    from public.rounds ro where ro.id = new.round_id;
  end if;
  return new;
end;
$$;
create trigger round_clarifications_notify
  after update of answer on public.round_clarifications
  for each row execute function public.on_clarification_notify();

-- deadline: open rounds closing within 24 hours, for people asked who have not answered yet.
create function public.notify_deadlines()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  with due as (
    select distinct a.user_id, ro.id, ro.team_id, ro.question, ro.deadline
    from public.rounds ro
    join public.round_questions q on q.round_id = ro.id
    join public.round_question_asked a on a.question_id = q.id
    where ro.status = 'open'
      and ro.deadline between now() and now() + interval '24 hours'
      and a.user_id is distinct from ro.created_by
      and not exists (select 1 from public.responses r where r.round_id = ro.id and r.author_id = a.user_id)
  )
  insert into public.notifications (user_id, team_id, kind, title, body, link, ref_id)
  select user_id, team_id, 'deadline', left('Frist endet bald: ' || question, 300),
         'Bis ' || to_char(deadline at time zone 'Europe/Berlin', 'DD.MM.YYYY, HH24:MI') || ' Uhr',
         '/app/runden/' || id, id
  from due
  on conflict (user_id, kind, ref_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.notify_deadlines() from public, anon, authenticated;

-- Older than 60 days and read: gone.
create function public.purge_notifications()
returns void
language sql security definer set search_path = ''
as $$
  delete from public.notifications where read_at is not null and created_at < now() - interval '60 days';
$$;
revoke execute on function public.purge_notifications() from public, anon, authenticated;

select cron.schedule('notify-deadlines', '*/15 * * * *', $$select public.notify_deadlines()$$);
select cron.schedule('purge-notifications', '41 3 * * *', $$select public.purge_notifications()$$);

alter publication supabase_realtime add table public.notifications;
