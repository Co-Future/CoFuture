-- Rückkanal (step 9a): questions and hints from the team, answers from anyone in the team.
-- Everyone in the team sees every thread and every reply (Gestaltungsprinzip: gleiche Sicht für alle).
-- Anonymous threads store no author on the visible row; ownership lives in feedback_owners,
-- which only the owner can read. So neither the API nor Realtime can reveal who asked.

create type public.feedback_kind as enum ('question', 'hint');
create type public.feedback_status as enum ('open', 'answered');

create table public.feedback_threads (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  kind public.feedback_kind not null default 'question',
  body text not null check (char_length(body) between 3 and 2000),
  -- null when the thread was sent anonymously
  author_id uuid references public.profiles (id) on delete set null,
  status public.feedback_status not null default 'open',
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index feedback_threads_team_idx on public.feedback_threads (team_id, created_at desc);

-- Who wrote a thread, also for anonymous ones. Private to the owner.
create table public.feedback_owners (
  thread_id uuid primary key references public.feedback_threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade
);
create index feedback_owners_user_idx on public.feedback_owners (user_id);

create table public.feedback_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.feedback_threads (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index feedback_replies_thread_idx on public.feedback_replies (thread_id, created_at);

alter table public.feedback_threads enable row level security;
alter table public.feedback_owners enable row level security;
alter table public.feedback_replies enable row level security;

-- Read: everyone in the team. Writes only through the functions below.
create policy feedback_threads_select on public.feedback_threads
  for select to authenticated using (public.is_team_member(team_id));

create policy feedback_owners_select on public.feedback_owners
  for select to authenticated using (user_id = (select auth.uid()));

create policy feedback_replies_select on public.feedback_replies
  for select to authenticated using (
    exists (select 1 from public.feedback_threads t where t.id = thread_id and public.is_team_member(t.team_id))
  );

revoke insert, update, delete on public.feedback_threads, public.feedback_owners, public.feedback_replies
  from anon, authenticated;
grant select on public.feedback_threads, public.feedback_owners, public.feedback_replies to authenticated;

-- Team lead or owner of the team's organization.
create function public.leads_team(p_team_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_team_lead(p_team_id)
    or exists (select 1 from public.teams t where t.id = p_team_id and public.is_org_admin(t.organization_id));
$$;
revoke execute on function public.leads_team(uuid) from public, anon;
grant execute on function public.leads_team(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Sends a question or hint to the team. Members, no guests.
create function public.create_feedback(
  p_team_id uuid,
  p_body text,
  p_kind public.feedback_kind default 'question',
  p_anonymous boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
  me uuid := (select auth.uid());
begin
  if not public.is_team_member(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only team members can write here' using errcode = '42501';
  end if;
  insert into public.feedback_threads (team_id, kind, body, author_id)
  values (p_team_id, p_kind, trim(p_body), case when p_anonymous then null else me end)
  returning id into new_id;
  insert into public.feedback_owners (thread_id, user_id) values (new_id, me);
  return new_id;
end;
$$;

-- Replies to a thread. Anyone in the team except guests, always with the display name.
create function public.reply_feedback(p_thread_id uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  t public.feedback_threads;
  new_id uuid;
begin
  select * into t from public.feedback_threads where id = p_thread_id;
  if not found or not public.is_team_member(t.team_id) then
    raise exception 'thread not found' using errcode = 'P0002';
  end if;
  if public.is_guest_for_team(t.team_id) then
    raise exception 'guests cannot reply' using errcode = '42501';
  end if;
  insert into public.feedback_replies (thread_id, author_id, body)
  values (p_thread_id, (select auth.uid()), trim(p_body))
  returning id into new_id;
  return new_id;
end;
$$;

-- Marks a thread as answered or open again: whoever wrote it, the team lead or the organization owner.
create function public.set_feedback_status(p_thread_id uuid, p_status public.feedback_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t public.feedback_threads;
begin
  select * into t from public.feedback_threads where id = p_thread_id;
  if not found or not public.is_team_member(t.team_id) then
    raise exception 'thread not found' using errcode = 'P0002';
  end if;
  if not (
    public.leads_team(t.team_id)
    or exists (select 1 from public.feedback_owners o where o.thread_id = p_thread_id and o.user_id = (select auth.uid()))
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.feedback_threads
  set status = p_status, answered_at = case when p_status = 'answered' then now() end
  where id = p_thread_id;
end;
$$;

-- Deletes a thread: whoever wrote it while nobody has replied, or the organization owner.
create function public.delete_feedback(p_thread_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t public.feedback_threads;
  mine boolean;
begin
  select * into t from public.feedback_threads where id = p_thread_id;
  if not found or not public.is_team_member(t.team_id) then
    raise exception 'thread not found' using errcode = 'P0002';
  end if;
  mine := exists (select 1 from public.feedback_owners o where o.thread_id = p_thread_id and o.user_id = (select auth.uid()));
  if exists (select 1 from public.teams tm where tm.id = t.team_id and public.is_org_admin(tm.organization_id)) then
    null;
  elsif mine and not exists (select 1 from public.feedback_replies r where r.thread_id = p_thread_id) then
    null;
  elsif mine then
    raise exception 'thread has replies' using errcode = 'P0001', hint = 'has_replies';
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.feedback_threads where id = p_thread_id;
end;
$$;

revoke execute on function public.create_feedback(uuid, text, public.feedback_kind, boolean),
  public.reply_feedback(uuid, text),
  public.set_feedback_status(uuid, public.feedback_status),
  public.delete_feedback(uuid) from public, anon;
grant execute on function public.create_feedback(uuid, text, public.feedback_kind, boolean),
  public.reply_feedback(uuid, text),
  public.set_feedback_status(uuid, public.feedback_status),
  public.delete_feedback(uuid) to authenticated;

-- Live updates: new threads, replies, status changes. RLS applies to every subscriber.
alter publication supabase_realtime add table public.feedback_threads;
alter publication supabase_realtime add table public.feedback_replies;
