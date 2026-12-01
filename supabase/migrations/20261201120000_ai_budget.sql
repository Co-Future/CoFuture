-- Limit and cache for AI calls someone waits for (review finding #65, 01.12.2026).
-- Both tables are server-only: RLS on, no policies, no grants. The app reaches them with the
-- secret key from server code (lib/ai/budget.ts), never from the browser, so nobody can read
-- another person's usage or plant an answer in the cache.

-- Answers from the knowledge store, keyed by a hash over prompt version, input, conversation and
-- the exact sources (ids and content). Whoever gets the same key saw the same sources, so the
-- answer reveals nothing new to them.
create table public.ai_answer_cache (
  key text primary key check (char_length(key) = 64),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

-- One row per model call, for the per-person limit.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('knowledge', 'bundle', 'proposal')),
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, kind, created_at desc);

alter table public.ai_answer_cache enable row level security;
alter table public.ai_usage enable row level security;
revoke all on public.ai_answer_cache, public.ai_usage from anon, authenticated;

create function public.purge_ai_budget()
returns void
language sql security definer set search_path = ''
as $$
  delete from public.ai_answer_cache where created_at < now() - interval '7 days';
  delete from public.ai_usage where created_at < now() - interval '1 day';
$$;
revoke execute on function public.purge_ai_budget() from public, anon, authenticated;

select cron.schedule('purge-ai-budget', '23 4 * * *', $$select public.purge_ai_budget()$$);
