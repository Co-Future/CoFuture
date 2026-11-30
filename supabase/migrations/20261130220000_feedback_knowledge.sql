-- Rückkanal in the knowledge store (step 9c, ADR 013 addendum 30.11.2026).
-- An answered thread with at least one reply becomes one item: the question or hint and the replies,
-- without names. It is visible to the whole team, like the thread itself (everyone in the team sees
-- the Rückkanal). Reopening the thread removes the item, new replies update it, deleting the thread
-- deletes it (foreign key).
--
-- The new enum value is only used inside function bodies, which run after this migration has been
-- committed. Existing answered threads are added afterwards with sync_feedback_knowledge() (see PR).

alter type public.knowledge_kind add value if not exists 'feedback';

alter table public.knowledge_items
  alter column round_id drop not null,
  add column feedback_thread_id uuid references public.feedback_threads (id) on delete cascade;
create unique index knowledge_items_feedback_idx on public.knowledge_items (feedback_thread_id)
  where feedback_thread_id is not null;

-- Visibility: Rückkanal items like the Rückkanal (team members), everything else as before.
drop policy "knowledge_items_select" on public.knowledge_items;
create policy "knowledge_items_select" on public.knowledge_items for select to authenticated
  using (
    case
      when feedback_thread_id is not null then public.is_team_member(team_id)
      else public.can_see_knowledge(kind, round_id, question_id)
    end
  );

-- Rebuilds the item of one thread.
create function public.sync_feedback_knowledge(p_thread_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  answers text;
begin
  delete from public.knowledge_items where feedback_thread_id = p_thread_id;

  select ft.id, ft.team_id, ft.kind, ft.body, ft.status, tm.organization_id, b.title as briefing
  into t
  from public.feedback_threads ft
  join public.teams tm on tm.id = ft.team_id
  left join public.feedback_briefings b on b.id = ft.briefing_id
  where ft.id = p_thread_id;
  if not found or t.status <> 'answered' then
    return;
  end if;

  -- Replies without names; a reply from the team lead is marked as such (a role, not a person).
  select string_agg(
           '- ' || case when lead.user_id is not null then 'Leitung: ' else '' end || trim(r.body),
           E'\n' order by r.created_at)
  into answers
  from public.feedback_replies r
  left join public.team_members lead
    on lead.team_id = t.team_id and lead.user_id = r.author_id and lead.role = 'lead'
  where r.thread_id = p_thread_id;
  if answers is null then
    return;
  end if;

  insert into public.knowledge_items
    (organization_id, team_id, feedback_thread_id, kind, question, title, content)
  values (
    t.organization_id,
    t.team_id,
    t.id,
    'feedback',
    case when t.briefing is not null then 'Rückfrage zum Briefing „' || t.briefing || '“'
         when t.kind = 'hint' then 'Hinweis im Rückkanal'
         else 'Frage im Rückkanal' end,
    left(regexp_replace(trim(t.body), '\s+', ' ', 'g'), 160),
    trim(t.body) || E'\n\nAntworten:\n' || answers
  );
end;
$$;
revoke execute on function public.sync_feedback_knowledge(uuid) from public, anon, authenticated;

create function public.on_feedback_thread_knowledge()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.sync_feedback_knowledge(new.id);
  return new;
end;
$$;
create trigger feedback_threads_knowledge
  after update of status, body on public.feedback_threads
  for each row execute function public.on_feedback_thread_knowledge();

create function public.on_feedback_reply_knowledge()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.feedback_threads where id = new.thread_id and status = 'answered') then
    perform public.sync_feedback_knowledge(new.thread_id);
  end if;
  return new;
end;
$$;
create trigger feedback_replies_knowledge
  after insert on public.feedback_replies
  for each row execute function public.on_feedback_reply_knowledge();

-- Search returns the thread id, so the result links to the Rückkanal.
drop function public.search_knowledge(uuid, text, extensions.vector, uuid, double precision, integer);
create function public.search_knowledge(
  p_organization_id uuid,
  p_query text,
  p_embedding extensions.vector(768) default null,
  p_team_id uuid default null,
  p_min_similarity double precision default 0.65,
  p_limit integer default 20
)
returns table (
  id uuid,
  kind public.knowledge_kind,
  cluster_kind text,
  title text,
  question text,
  content text,
  snippet text,
  round_id uuid,
  question_id uuid,
  team_id uuid,
  feedback_thread_id uuid,
  created_at timestamptz,
  score double precision,
  matched_text boolean,
  similarity double precision
)
language sql stable security invoker set search_path = ''
as $$
  with params as (
    select websearch_to_tsquery('german'::regconfig, coalesce(p_query, '')) as tsq
  ),
  scope as (
    select k.* from public.knowledge_items k
    where k.organization_id = p_organization_id
      and (p_team_id is null or k.team_id = p_team_id)
  ),
  text_hits as (
    select s.id, row_number() over (order by ts_rank_cd(s.search, p.tsq) desc, s.created_at desc) as rank
    from scope s, params p
    where s.search @@ p.tsq
    limit 50
  ),
  vector_hits as (
    select v.id, v.similarity, row_number() over (order by v.similarity desc) as rank
    from (
      select s.id, 1 - (s.embedding operator(extensions.<=>) p_embedding) as similarity
      from scope s
      where p_embedding is not null and s.embedding is not null
      order by s.embedding operator(extensions.<=>) p_embedding
      limit 50
    ) v
    where v.similarity >= p_min_similarity
  ),
  fused as (
    select coalesce(t.id, v.id) as id,
           coalesce(1.0 / (60 + t.rank), 0) + coalesce(1.0 / (60 + v.rank), 0) as score,
           t.id is not null as matched_text,
           v.similarity
    from text_hits t full outer join vector_hits v on v.id = t.id
  )
  select k.id, k.kind, k.cluster_kind, k.title, k.question, k.content,
         ts_headline('german'::regconfig, k.content, p.tsq,
                     'StartSel=[[, StopSel=]], MaxWords=40, MinWords=15, ShortWord=2, HighlightAll=false') as snippet,
         k.round_id, k.question_id, k.team_id, k.feedback_thread_id, k.created_at,
         f.score::double precision, f.matched_text, f.similarity
  from fused f
  join public.knowledge_items k on k.id = f.id
  cross join params p
  order by f.score desc, k.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function public.search_knowledge(uuid, text, extensions.vector, uuid, double precision, integer) from public, anon;
grant execute on function public.search_knowledge(uuid, text, extensions.vector, uuid, double precision, integer) to authenticated;
