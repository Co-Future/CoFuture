-- Webseiten-Anfragen (roadmap): a public request form per organization, as a link or embedded.
-- Submissions land in the Kundenkontakt as a customer request (source 'web'), assigned to a default team.
-- Spam protection: honeypot (in the route handler) and a rate limit in Postgres. The browser never
-- touches the tables; the public route calls submit_web_request() with the anon key.

create table public.web_forms (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  -- Secret part of the public link /anfrage/{token}. A new token makes old links stop working.
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  active boolean not null default true,
  default_team_id uuid references public.teams (id) on delete set null,
  intro text check (char_length(intro) <= 600),
  categories text[] not null default array['Angebot', 'Support', 'Rückfrage', 'Sonstiges']
    check (cardinality(categories) between 1 and 8),
  created_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.web_forms enable row level security;
revoke all on public.web_forms from anon, authenticated;
grant select on public.web_forms to authenticated;
create policy web_forms_select on public.web_forms for select to authenticated using (public.is_org_staff(organization_id));

-- Hashed client addresses for the rate limit; rows older than a day are removed on the way.
create table public.web_request_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_hash text not null,
  created_at timestamptz not null default now()
);
create index web_request_log_lookup on public.web_request_log (organization_id, client_hash, created_at);
alter table public.web_request_log enable row level security;
revoke all on public.web_request_log from anon, authenticated;

-- Settings, organization owners only.
create function public.set_web_form(
  p_organization_id uuid,
  p_active boolean,
  p_default_team_id uuid,
  p_intro text,
  p_categories text[],
  p_new_token boolean default false
)
returns public.web_forms
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.web_forms;
  cats text[];
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'only organization owners set up the request form' using errcode = '42501';
  end if;
  if p_default_team_id is not null
     and not exists (select 1 from public.teams where id = p_default_team_id and organization_id = p_organization_id) then
    raise exception 'team not in organization' using errcode = 'P0001', hint = 'invalid_team';
  end if;
  select array_agg(distinct trim(c)) into cats from unnest(p_categories) c where trim(c) <> '';
  if coalesce(cardinality(cats), 0) not between 1 and 8 or exists (select 1 from unnest(cats) c where char_length(c) > 40) then
    raise exception 'between 1 and 8 categories' using errcode = 'P0001', hint = 'invalid_categories';
  end if;

  insert into public.web_forms (organization_id, active, default_team_id, intro, categories, created_by)
  values (p_organization_id, p_active, p_default_team_id, nullif(trim(coalesce(p_intro, '')), ''), cats, (select auth.uid()))
  on conflict (organization_id) do update
    set active = excluded.active, default_team_id = excluded.default_team_id, intro = excluded.intro,
        categories = excluded.categories, created_by = excluded.created_by, updated_at = now(),
        token = case when p_new_token then encode(extensions.gen_random_bytes(12), 'hex') else public.web_forms.token end;
  select * into f from public.web_forms where organization_id = p_organization_id;
  return f;
end;
$$;
revoke execute on function public.set_web_form(uuid, boolean, uuid, text, text[], boolean) from public, anon;
grant execute on function public.set_web_form(uuid, boolean, uuid, text, text[], boolean) to authenticated;

-- What the public page shows: organization name, intro, categories. Nothing else.
create function public.web_form_public(p_token text)
returns table (organization_name text, intro text, categories text[])
language sql stable security definer
set search_path = ''
as $$
  select o.name, f.intro, f.categories
  from public.web_forms f join public.organizations o on o.id = f.organization_id
  where f.token = p_token and f.active;
$$;
revoke execute on function public.web_form_public(text) from public;
grant execute on function public.web_form_public(text) to anon, authenticated;

-- One submission. Finds the customer by e-mail within the organization or creates one, then adds the
-- request. Rate limit: 5 per client and hour, 200 per organization and day. Returns the request id
-- (for the summary step on the server) or raises with a hint.
create function public.submit_web_request(
  p_token text,
  p_client_hash text,
  p_name text,
  p_company text,
  p_email text,
  p_phone text,
  p_category text,
  p_message text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.web_forms;
  cust uuid;
  req uuid;
  title text;
begin
  select * into f from public.web_forms where token = p_token and active;
  if not found then
    raise exception 'form not found' using errcode = 'P0002', hint = 'not_found';
  end if;
  if char_length(coalesce(p_client_hash, '')) <> 64 then
    raise exception 'missing client' using errcode = 'P0001', hint = 'invalid_input';
  end if;

  delete from public.web_request_log where created_at < now() - interval '1 day';
  if (select count(*) from public.web_request_log
      where organization_id = f.organization_id and client_hash = p_client_hash and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.web_request_log where organization_id = f.organization_id) >= 200 then
    raise exception 'too many requests' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  insert into public.web_request_log (organization_id, client_hash) values (f.organization_id, p_client_hash);

  if char_length(trim(coalesce(p_name, ''))) not between 1 and 200
     or char_length(trim(coalesce(p_email, ''))) not between 3 and 320
     or char_length(trim(coalesce(p_message, ''))) not between 10 and 5000 then
    raise exception 'invalid input' using errcode = 'P0001', hint = 'invalid_input';
  end if;

  select id into cust from public.customers
  where organization_id = f.organization_id and lower(email) = lower(trim(p_email))
  order by created_at limit 1;
  if cust is null then
    insert into public.customers (organization_id, name, contact_name, email, phone)
    values (f.organization_id, coalesce(nullif(trim(p_company), ''), trim(p_name)), trim(p_name), trim(p_email), nullif(trim(coalesce(p_phone, '')), ''))
    returning id into cust;
  end if;

  title := left(regexp_replace(trim(p_message), '\s+', ' ', 'g'), 80);
  if char_length(trim(p_message)) > 80 then
    title := title || ' …';
  end if;
  insert into public.customer_requests (organization_id, customer_id, team_id, title, body, category, source)
  values (f.organization_id, cust, f.default_team_id, title, trim(p_message),
          case when p_category = any (f.categories) then p_category end, 'web')
  returning id into req;
  return req;
end;
$$;
revoke execute on function public.submit_web_request(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_web_request(text, text, text, text, text, text, text, text) to anon, authenticated;
