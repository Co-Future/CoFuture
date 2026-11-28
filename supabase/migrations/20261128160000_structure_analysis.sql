-- Structure analysis (ADR 014): processes, use cases, problems and requirements per question.
-- They live in analyses.map next to the perspective map (no new table). This migration only lets them
-- through round_analysis(), with the same visibility rule as the clusters (ADR 012):
-- parts of questions you may not see are left out.
--   structures          [{ question_id, kind, title, summary, source_ids, fields, … }]
--   structure_overviews [{ question_id, text, source_ids }]
--   structures_failed   [question_id, …]  questions whose structure analysis failed
--   structures_version  prompt version, null for analyses made before or without the structure analysis

create or replace function public.round_analysis(p_round_id uuid)
returns table (map jsonb, model text, prompt_version text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select
    jsonb_build_object(
      'clusters', coalesce((
        select jsonb_agg(
          case when c ->> 'question_id' is null or public.can_see_question((c ->> 'question_id')::uuid) then c end
          order by ord)
        from jsonb_array_elements(a.map -> 'clusters') with ordinality as x(c, ord)
      ), '[]'::jsonb),
      'open_questions', coalesce((
        select jsonb_agg(o order by ord)
        from jsonb_array_elements(a.map -> 'open_questions') with ordinality as y(o, ord)
        where o ->> 'question_id' is null or public.can_see_question((o ->> 'question_id')::uuid)
      ), '[]'::jsonb),
      'overviews', coalesce((
        select jsonb_agg(v order by ord)
        from jsonb_array_elements(coalesce(a.map -> 'overviews', '[]'::jsonb)) with ordinality as z(v, ord)
        where v ->> 'question_id' is null or public.can_see_question((v ->> 'question_id')::uuid)
      ), '[]'::jsonb),
      'structures', coalesce((
        select jsonb_agg(s order by ord)
        from jsonb_array_elements(coalesce(a.map -> 'structures', '[]'::jsonb)) with ordinality as w(s, ord)
        where s ->> 'question_id' is null or public.can_see_question((s ->> 'question_id')::uuid)
      ), '[]'::jsonb),
      'structure_overviews', coalesce((
        select jsonb_agg(so order by ord)
        from jsonb_array_elements(coalesce(a.map -> 'structure_overviews', '[]'::jsonb)) with ordinality as u(so, ord)
        where so ->> 'question_id' is null or public.can_see_question((so ->> 'question_id')::uuid)
      ), '[]'::jsonb),
      'structures_failed', coalesce((
        select jsonb_agg(f order by ord)
        from jsonb_array_elements_text(coalesce(a.map -> 'structures_failed', '[]'::jsonb)) with ordinality as t(f, ord)
        where public.can_see_question(f::uuid)
      ), '[]'::jsonb),
      'structures_version', a.map -> 'structures_version'
    ),
    a.model, a.prompt_version, a.created_at
  from public.analyses a
  where a.round_id = p_round_id and public.can_see_round(p_round_id);
$$;
