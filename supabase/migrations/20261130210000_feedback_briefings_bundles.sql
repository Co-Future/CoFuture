-- Rückkanal (step 9b): briefings of the lead with follow-up questions, and similar questions bundled by AsyncMeet.

-- ---------------------------------------------------------------------------
-- Briefings: the lead informs the team; questions on a briefing are ordinary feedback threads.
-- ---------------------------------------------------------------------------
create table public.feedback_briefings (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 3 and 200),
  body text not null check (char_length(body) between 3 and 8000),
  created_at timestamptz not null default now()
);
create index feedback_briefings_team_idx on public.feedback_briefings (team_id, created_at desc);

alter table public.feedback_threads
  add column briefing_id uuid references public.feedback_briefings (id) on delete set null;
create index feedback_threads_briefing_idx on public.feedback_threads (briefing_id);

alter table public.feedback_briefings enable row level security;
create policy feedback_briefings_select on public.feedback_briefings
  for select to authenticated using (public.is_team_member(team_id));
revoke insert, update, delete on public.feedback_briefings from anon, authenticated;
grant select on public.feedback_briefings to authenticated;

-- Team lead or organization owner writes a briefing.
create function public.create_briefing(p_team_id uuid, p_title text, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.is_team_member(p_team_id) and not public.leads_team(p_team_id) then
    raise exception 'team not found' using errcode = 'P0002';
  end if;
  if not public.leads_team(p_team_id) then
    raise exception 'only the lead writes briefings' using errcode = '42501';
  end if;
  insert into public.feedback_briefings (team_id, author_id, title, body)
  values (p_team_id, (select auth.uid()), trim(p_title), trim(p_body))
  returning id into new_id;
  return new_id;
end;
$$;

-- Whoever wrote it or the organization owner. Questions on it stay, without the link.
create function public.delete_briefing(p_briefing_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.feedback_briefings;
begin
  select * into b from public.feedback_briefings where id = p_briefing_id;
  if not found or not public.is_team_member(b.team_id) then
    raise exception 'briefing not found' using errcode = 'P0002';
  end if;
  if b.author_id is distinct from (select auth.uid())
    and not exists (select 1 from public.teams t where t.id = b.team_id and public.is_org_admin(t.organization_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.feedback_briefings where id = p_briefing_id;
end;
$$;

-- create_feedback gains an optional briefing the question refers to (same team).
drop function public.create_feedback(uuid, text, public.feedback_kind, boolean);
create function public.create_feedback(
  p_team_id uuid,
  p_body text,
  p_kind public.feedback_kind default 'question',
  p_anonymous boolean default false,
  p_briefing_id uuid default null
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
  if p_briefing_id is not null and not exists (
    select 1 from public.feedback_briefings b where b.id = p_briefing_id and b.team_id = p_team_id
  ) then
    raise exception 'briefing not in this team' using errcode = 'P0001', hint = 'invalid_briefing';
  end if;
  insert into public.feedback_threads (team_id, kind, body, author_id, briefing_id)
  values (p_team_id, p_kind, trim(p_body), case when p_anonymous then null else me end, p_briefing_id)
  returning id into new_id;
  insert into public.feedback_owners (thread_id, user_id) values (new_id, me);
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bundles: one current grouping of the open threads per team, the same for everyone.
-- groups: [{ "title": text, "summary": text, "thread_ids": [uuid, …] }]
-- ---------------------------------------------------------------------------
create table public.feedback_bundles (
  team_id uuid primary key references public.teams (id) on delete cascade,
  groups jsonb not null default '[]'::jsonb,
  thread_count integer not null default 0,
  provider text,
  model text,
  prompt_version text,
  created_at timestamptz not null default now()
);
alter table public.feedback_bundles enable row level security;
create policy feedback_bundles_select on public.feedback_bundles
  for select to authenticated using (public.is_team_member(team_id));
revoke insert, update, delete on public.feedback_bundles from anon, authenticated;
grant select on public.feedback_bundles to authenticated;

-- Stores the result computed by the app. Members, no guests. Every thread id must belong to the team.
create function public.save_feedback_bundle(
  p_team_id uuid,
  p_groups jsonb,
  p_thread_count integer,
  p_provider text,
  p_model text,
  p_prompt_version text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_team_member(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only team members can bundle' using errcode = '42501';
  end if;
  if jsonb_typeof(p_groups) <> 'array' then
    raise exception 'groups must be a list' using errcode = 'P0001', hint = 'invalid_groups';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_groups) g, jsonb_array_elements_text(coalesce(g -> 'thread_ids', '[]'::jsonb)) tid
    where not exists (select 1 from public.feedback_threads t where t.id::text = tid and t.team_id = p_team_id)
  ) then
    raise exception 'thread not in this team' using errcode = 'P0001', hint = 'invalid_groups';
  end if;
  insert into public.feedback_bundles (team_id, groups, thread_count, provider, model, prompt_version, created_at)
  values (p_team_id, p_groups, p_thread_count, p_provider, p_model, p_prompt_version, now())
  on conflict (team_id) do update
    set groups = excluded.groups, thread_count = excluded.thread_count, provider = excluded.provider,
        model = excluded.model, prompt_version = excluded.prompt_version, created_at = excluded.created_at;
end;
$$;

revoke execute on function public.create_briefing(uuid, text, text),
  public.delete_briefing(uuid),
  public.create_feedback(uuid, text, public.feedback_kind, boolean, uuid),
  public.save_feedback_bundle(uuid, jsonb, integer, text, text, text) from public, anon;
grant execute on function public.create_briefing(uuid, text, text),
  public.delete_briefing(uuid),
  public.create_feedback(uuid, text, public.feedback_kind, boolean, uuid),
  public.save_feedback_bundle(uuid, jsonb, integer, text, text, text) to authenticated;

alter publication supabase_realtime add table public.feedback_briefings;
alter publication supabase_realtime add table public.feedback_bundles;
