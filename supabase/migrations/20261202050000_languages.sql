-- Mehrsprachigkeit (roadmap): everyone picks a preferred language. Questions, summaries and decisions
-- are shown in that language next to the original; answers are understood in any language.
-- Translations are cached by text hash and language, server only (the browser never reads the cache).

alter table public.profiles add column language text not null default 'de'
  check (language in ('de', 'en', 'tr', 'pl', 'uk', 'ru', 'ar', 'es', 'fr', 'it'));
grant update (language) on public.profiles to authenticated;

create table public.text_translations (
  -- sha256 of the original text; the same text is translated once per language.
  source_hash text not null check (char_length(source_hash) = 64),
  language text not null,
  text text not null,
  model text,
  prompt_version text,
  created_at timestamptz not null default now(),
  primary key (source_hash, language)
);
alter table public.text_translations enable row level security;
revoke all on public.text_translations from anon, authenticated;

-- Old translations are cheap to redo; keep the cache small.
select cron.schedule('purge-translations', '30 3 * * *', $$delete from public.text_translations where created_at < now() - interval '90 days'$$);
