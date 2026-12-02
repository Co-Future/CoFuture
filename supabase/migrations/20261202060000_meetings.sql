-- Besprechungen (roadmap): a meeting with an agenda everyone in the team can add to, a recording in the
-- browser or as an uploaded file, a transcript with timestamps and a protocol (summary, decisions,
-- tasks) where every point names the passages it rests on. Same view for everyone in the team.
-- The audio goes into the private bucket "voice" and is deleted after transcription (max. 24 h).

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  scheduled_at timestamptz,
  status text not null default 'planned' check (status in ('planned', 'processing', 'done', 'failed')),
  error text,
  -- [{ id: "S1", start: seconds, text }]
  transcript jsonb,
  -- { summary: [{ text, segment_ids }], decisions: [...], tasks: [{ text, owner, due, segment_ids }], open_questions: [...] }
  protocol jsonb,
  duration_seconds integer,
  model text,
  prompt_version text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index meetings_team on public.meetings (team_id, coalesce(scheduled_at, created_at) desc);

create table public.meeting_agenda_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index meeting_agenda_meeting on public.meeting_agenda_items (meeting_id, created_at);

alter table public.meetings enable row level security;
alter table public.meeting_agenda_items enable row level security;
revoke all on public.meetings, public.meeting_agenda_items from anon;
grant select, insert, delete on public.meetings to authenticated;
grant update (title, scheduled_at) on public.meetings to authenticated;
grant select, insert, delete on public.meeting_agenda_items to authenticated;

create policy meetings_select on public.meetings for select to authenticated using (public.is_team_member(team_id));
create policy meetings_insert on public.meetings for insert to authenticated
  with check (public.is_team_member(team_id) and not public.is_guest_for_team(team_id) and created_by = (select auth.uid()));
create policy meetings_update on public.meetings for update to authenticated
  using (public.is_team_member(team_id) and (created_by = (select auth.uid()) or public.is_team_lead(team_id)) and status = 'planned');
create policy meetings_delete on public.meetings for delete to authenticated
  using (created_by = (select auth.uid()) or public.is_team_lead(team_id));

create policy agenda_select on public.meeting_agenda_items for select to authenticated
  using (exists (select 1 from public.meetings m where m.id = meeting_id and public.is_team_member(m.team_id)));
-- Everyone in the team adds points while the meeting is still planned.
create policy agenda_insert on public.meeting_agenda_items for insert to authenticated
  with check (
    added_by = (select auth.uid())
    and exists (select 1 from public.meetings m where m.id = meeting_id and m.status = 'planned' and public.is_team_member(m.team_id))
  );
create policy agenda_delete on public.meeting_agenda_items for delete to authenticated
  using (
    exists (
      select 1 from public.meetings m
      where m.id = meeting_id and m.status = 'planned'
        and (added_by = (select auth.uid()) or m.created_by = (select auth.uid()) or public.is_team_lead(m.team_id))
    )
  );

-- Starter or team lead hand in the recording: the meeting moves to "processing" and a transcription
-- job (purpose meeting) is queued. Returns the job id.
create function public.queue_meeting_recording(p_meeting_id uuid, p_path text, p_mime text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  m public.meetings;
  job uuid;
  me uuid := (select auth.uid());
begin
  select * into m from public.meetings where id = p_meeting_id for update;
  if not found or not public.is_team_member(m.team_id) then
    raise exception 'meeting not found' using errcode = 'P0002';
  end if;
  if public.is_guest_for_team(m.team_id) or not (m.created_by = me or public.is_team_lead(m.team_id)) then
    raise exception 'only the starter or the team lead' using errcode = '42501';
  end if;
  if m.status = 'processing' then
    raise exception 'already processing' using errcode = 'P0001', hint = 'busy';
  end if;
  if split_part(p_path, '/', 1) <> me::text then
    raise exception 'not your recording' using errcode = '42501';
  end if;
  update public.meetings set status = 'processing', error = null where id = p_meeting_id;
  insert into public.analysis_jobs (kind, team_id, created_by, payload)
  values ('transcribe', m.team_id, me, jsonb_build_object('path', p_path, 'mime', p_mime, 'purpose', 'meeting', 'meeting_id', p_meeting_id))
  returning id into job;
  return job;
end;
$$;
revoke execute on function public.queue_meeting_recording(uuid, text, text) from public, anon;
grant execute on function public.queue_meeting_recording(uuid, text, text) to authenticated;
