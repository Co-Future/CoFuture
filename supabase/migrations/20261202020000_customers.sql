-- Kundenkontakt (roadmap): customer records per organization with a timeline, requests assigned to a
-- team with a status, and a summary of the history with sources. Same view for everyone in the
-- organization except guests. Deleting a customer removes everything about them.

-- Everyone in the organization except guests.
create function public.is_org_staff(p_org_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org_id and user_id = (select auth.uid()) and role::text <> 'guest'
  );
$$;
revoke execute on function public.is_org_staff(uuid) from public, anon;
grant execute on function public.is_org_staff(uuid) to authenticated;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  contact_name text check (char_length(contact_name) <= 200),
  email text check (char_length(email) <= 320),
  phone text check (char_length(phone) <= 60),
  notes text check (char_length(notes) <= 4000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_org_name on public.customers (organization_id, lower(name));

create table public.customer_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 8000),
  category text check (char_length(category) <= 60),
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'waiting', 'done')),
  source text not null default 'manual' check (source in ('manual', 'email', 'web')),
  -- Short summary (AI or person), never the only copy: body keeps the original.
  summary text check (char_length(summary) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_requests_org_status on public.customer_requests (organization_id, status, created_at desc);
create index customer_requests_customer on public.customer_requests (customer_id, created_at desc);

create table public.customer_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  kind text not null check (kind in ('note', 'email', 'request', 'status', 'meeting')),
  title text not null check (char_length(title) between 1 and 300),
  body text not null default '' check (char_length(body) <= 8000),
  request_id uuid references public.customer_requests (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index customer_events_customer on public.customer_events (customer_id, created_at desc);

create table public.customer_summaries (
  customer_id uuid primary key references public.customers (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- [{ text, event_ids[] }]: every point names the timeline entries it rests on.
  points jsonb not null default '[]',
  open_items jsonb not null default '[]',
  event_count integer not null default 0,
  model text,
  prompt_version text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- RLS: organization staff read and write; deleting a customer only for organization owners.
alter table public.customers enable row level security;
alter table public.customer_requests enable row level security;
alter table public.customer_events enable row level security;
alter table public.customer_summaries enable row level security;
revoke all on public.customers, public.customer_requests, public.customer_events, public.customer_summaries from anon;

create policy customers_select on public.customers for select to authenticated using (public.is_org_staff(organization_id));
create policy customers_insert on public.customers for insert to authenticated
  with check (public.is_org_staff(organization_id) and created_by = (select auth.uid()));
create policy customers_update on public.customers for update to authenticated
  using (public.is_org_staff(organization_id)) with check (public.is_org_staff(organization_id));
create policy customers_delete on public.customers for delete to authenticated using (public.is_org_admin(organization_id));

create policy customer_requests_select on public.customer_requests for select to authenticated using (public.is_org_staff(organization_id));
create policy customer_requests_insert on public.customer_requests for insert to authenticated
  with check (public.is_org_staff(organization_id) and created_by = (select auth.uid()));
create policy customer_requests_update on public.customer_requests for update to authenticated
  using (public.is_org_staff(organization_id)) with check (public.is_org_staff(organization_id));

create policy customer_events_select on public.customer_events for select to authenticated using (public.is_org_staff(organization_id));
create policy customer_events_insert on public.customer_events for insert to authenticated
  with check (public.is_org_staff(organization_id) and created_by = (select auth.uid()) and kind in ('note', 'email'));
create policy customer_events_delete on public.customer_events for delete to authenticated
  using (public.is_org_staff(organization_id) and created_by = (select auth.uid()) and kind in ('note', 'email'));

create policy customer_summaries_select on public.customer_summaries for select to authenticated using (public.is_org_staff(organization_id));
-- Written only by the server (admin client) after the model call.

grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update on public.customer_requests to authenticated;
grant select, insert, delete on public.customer_events to authenticated;
grant select on public.customer_summaries to authenticated;

-- Consistency: requests and events belong to the customer's organization, teams too.
create function public.customer_child_guard()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  org uuid;
begin
  select organization_id into org from public.customers where id = new.customer_id;
  if org is null then
    raise exception 'customer not found' using errcode = 'P0001', hint = 'invalid_customer';
  end if;
  new.organization_id := org;
  if tg_table_name = 'customer_requests' then
    if new.team_id is not null and not exists (select 1 from public.teams where id = new.team_id and organization_id = org) then
      raise exception 'team not in organization' using errcode = 'P0001', hint = 'invalid_team';
    end if;
    if tg_op = 'UPDATE' then
      new.customer_id := old.customer_id;
      new.source := old.source;
      new.created_by := old.created_by;
      new.created_at := old.created_at;
      new.updated_at := now();
    end if;
  end if;
  return new;
end;
$$;
create trigger customer_requests_guard before insert or update on public.customer_requests
  for each row execute function public.customer_child_guard();
create trigger customer_events_guard before insert on public.customer_events
  for each row execute function public.customer_child_guard();

create function public.customers_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.organization_id := old.organization_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;
create trigger customers_touch before update on public.customers for each row execute function public.customers_touch();

create function public.request_status_label(p_status text)
returns text
language sql immutable
set search_path = ''
as $$
  select case p_status when 'new' then 'Neu' when 'in_progress' then 'In Arbeit' when 'waiting' then 'Wartet' else 'Erledigt' end;
$$;

-- Timeline entries for requests and their changes, and a notification to the team lead on assignment.
create function public.customer_request_events()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  team_name text;
begin
  if tg_op = 'INSERT' then
    insert into public.customer_events (organization_id, customer_id, kind, title, body, request_id, created_by)
    values (new.organization_id, new.customer_id, 'request',
            case new.source when 'web' then 'Anfrage über die Webseite: ' when 'email' then 'Anfrage per E-Mail: ' else 'Anfrage: ' end || new.title,
            coalesce(new.summary, left(new.body, 500)), new.id, me);
  else
    if new.status is distinct from old.status then
      insert into public.customer_events (organization_id, customer_id, kind, title, request_id, created_by)
      values (new.organization_id, new.customer_id, 'status',
              'Status „' || public.request_status_label(new.status) || '“: ' || new.title, new.id, me);
    end if;
  end if;
  if new.team_id is not null and (tg_op = 'INSERT' or new.team_id is distinct from old.team_id) then
    select name into team_name from public.teams where id = new.team_id;
    insert into public.customer_events (organization_id, customer_id, kind, title, request_id, created_by)
    values (new.organization_id, new.customer_id, 'status', 'Zugewiesen an ' || team_name || ': ' || new.title, new.id, me);
    perform public.notify(tm.user_id, new.team_id, 'customer_request', 'Neue Kundenanfrage für ' || team_name,
                          new.title, '/app/kunden/' || new.customer_id, new.id)
    from public.team_members tm
    where tm.team_id = new.team_id and tm.role::text = 'lead' and tm.user_id is distinct from me;
  end if;
  return null;
end;
$$;
create trigger customer_request_events after insert or update on public.customer_requests
  for each row execute function public.customer_request_events();

-- Notification kinds and AI usage kinds as a pattern, so new features do not have to redefine the full list.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind ~ '^[a-z_]{1,40}$');
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind ~ '^[a-z_]{1,40}$');
