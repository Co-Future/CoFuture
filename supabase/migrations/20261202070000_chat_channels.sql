-- Anbindung an Slack (roadmap, ADR 015): approved channels, their messages and the findings AsyncMeet proposes.
-- Only channels a team lead approves are read. Authors become "Person 1", "Person 2" per channel; the
-- Slack user id is kept only as a salted hash. Messages are deleted after 30 days, findings stay as proposals
-- until someone in the team confirms or dismisses them. Nothing is posted back to Slack.

create table public.chat_channels (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  provider text not null default 'slack' check (provider in ('slack')),
  -- Slack workspace id (T…) and channel id (C…), as Slack sends them in events.
  workspace_id text not null check (workspace_id ~ '^[A-Z0-9]{5,20}$'),
  channel_id text not null check (channel_id ~ '^[A-Z0-9]{5,20}$'),
  name text not null check (char_length(name) between 1 and 80),
  active boolean not null default true,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz not null default now(),
  -- When AsyncMeet last structured new messages from this channel.
  processed_at timestamptz,
  unique (provider, workspace_id, channel_id)
);
alter table public.chat_channels enable row level security;
revoke all on public.chat_channels from anon, authenticated;
grant select on public.chat_channels to authenticated;
create policy "chat_channels_select" on public.chat_channels for select to authenticated
  using (public.is_team_member(team_id));

-- Per channel: Slack user hash → "Person n". Never readable by users; only the label shows up.
create table public.chat_authors (
  channel_id uuid not null references public.chat_channels (id) on delete cascade,
  author_hash text not null,
  label text not null,
  primary key (channel_id, author_hash)
);
alter table public.chat_authors enable row level security;
revoke all on public.chat_authors from anon, authenticated;

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.chat_channels (id) on delete cascade,
  -- Slack message timestamp, unique per channel; used to link back to the original.
  external_ts text not null check (external_ts ~ '^[0-9]+\.[0-9]+$'),
  author_label text not null,
  body text not null check (char_length(body) between 1 and 4000),
  posted_at timestamptz not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (channel_id, external_ts)
);
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to authenticated;
-- Qualified: chat_channels has its own channel_id column (the Slack id).
create policy "chat_messages_select" on public.chat_messages for select to authenticated
  using (exists (select 1 from public.chat_channels c where c.id = chat_messages.channel_id and public.is_team_member(c.team_id)));
create index chat_messages_unprocessed on public.chat_messages (channel_id, posted_at) where processed_at is null;

create type public.chat_finding_kind as enum ('decision', 'task', 'question', 'problem');
create type public.chat_finding_status as enum ('proposed', 'confirmed', 'dismissed');

create table public.chat_findings (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.chat_channels (id) on delete cascade,
  kind public.chat_finding_kind not null,
  body text not null check (char_length(body) between 1 and 500),
  -- Tasks: who and until when, as written in the chat (labels like "Person 2", never real names).
  owner text,
  due text,
  -- literal: stated like this in a message; otherwise derived by AsyncMeet and shown as such.
  literal boolean not null default false,
  -- Slack timestamps of the messages it rests on. Kept after the messages are deleted, as a link to Slack.
  source_ts text[] not null check (cardinality(source_ts) > 0),
  status public.chat_finding_status not null default 'proposed',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  model text,
  prompt_version text
);
alter table public.chat_findings enable row level security;
revoke all on public.chat_findings from anon, authenticated;
grant select on public.chat_findings to authenticated;
create policy "chat_findings_select" on public.chat_findings for select to authenticated
  using (exists (select 1 from public.chat_channels c where c.id = chat_findings.channel_id and public.is_team_member(c.team_id)));
create index chat_findings_channel on public.chat_findings (channel_id, created_at desc);

-- Team lead approves a channel for the team (or reactivates it). Guests never.
create function public.approve_chat_channel(p_team_id uuid, p_workspace_id text, p_channel_id text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_team_lead(p_team_id) or public.is_guest_for_team(p_team_id) then
    raise exception 'only the team lead approves channels' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.chat_channels
    where provider = 'slack' and workspace_id = upper(p_workspace_id) and channel_id = upper(p_channel_id) and team_id <> p_team_id
  ) then
    raise exception 'channel belongs to another team' using errcode = '23505';
  end if;
  insert into public.chat_channels (team_id, workspace_id, channel_id, name, approved_by)
  values (p_team_id, upper(p_workspace_id), upper(p_channel_id), p_name, (select auth.uid()))
  on conflict (provider, workspace_id, channel_id)
    do update set name = excluded.name, active = true, approved_by = excluded.approved_by, approved_at = now()
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.approve_chat_channel(uuid, text, text, text) from public, anon;
grant execute on function public.approve_chat_channel(uuid, text, text, text) to authenticated;

-- Team lead pauses or resumes a channel. Paused channels store no new messages.
create function public.set_chat_channel_active(p_channel_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  select team_id into v_team from public.chat_channels where id = p_channel_id;
  if v_team is null then
    raise exception 'channel not found' using errcode = 'P0002';
  end if;
  if not public.is_team_lead(v_team) or public.is_guest_for_team(v_team) then
    raise exception 'only the team lead changes channels' using errcode = '42501';
  end if;
  update public.chat_channels set active = p_active where id = p_channel_id;
end;
$$;
revoke execute on function public.set_chat_channel_active(uuid, boolean) from public, anon;
grant execute on function public.set_chat_channel_active(uuid, boolean) to authenticated;

-- Anyone in the team except guests confirms or dismisses a proposed finding. Mensch entscheidet.
create function public.review_chat_finding(p_finding_id uuid, p_status public.chat_finding_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  if p_status = 'proposed' then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  select c.team_id into v_team
  from public.chat_findings f join public.chat_channels c on c.id = f.channel_id
  where f.id = p_finding_id;
  if v_team is null or not public.is_team_member(v_team) then
    raise exception 'finding not found' using errcode = 'P0002';
  end if;
  if public.is_guest_for_team(v_team) then
    raise exception 'guests do not review findings' using errcode = '42501';
  end if;
  update public.chat_findings
  set status = p_status, reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_finding_id;
end;
$$;
revoke execute on function public.review_chat_finding(uuid, public.chat_finding_status) from public, anon;
grant execute on function public.review_chat_finding(uuid, public.chat_finding_status) to authenticated;

-- Server side (secret key): label for an author hash, created on first sight.
create function public.chat_author_label(p_channel_id uuid, p_author_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text;
begin
  select label into v_label from public.chat_authors where channel_id = p_channel_id and author_hash = p_author_hash;
  if v_label is not null then
    return v_label;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_channel_id::text));
  insert into public.chat_authors (channel_id, author_hash, label)
  select p_channel_id, p_author_hash, 'Person ' || (count(*) + 1)
  from public.chat_authors where channel_id = p_channel_id
  on conflict do nothing;
  select label into v_label from public.chat_authors where channel_id = p_channel_id and author_hash = p_author_hash;
  return v_label;
end;
$$;
revoke execute on function public.chat_author_label(uuid, text) from public, anon, authenticated;

-- Messages older than 30 days are deleted. Findings keep their Slack timestamps as the link to the source.
select cron.schedule(
  'purge-chat-messages',
  '20 3 * * *',
  $$delete from public.chat_messages where posted_at < now() - interval '30 days'$$
);
