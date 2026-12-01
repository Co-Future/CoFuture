import type { SupabaseClient } from "@supabase/supabase-js";
import { embedTexts, MIN_SIMILARITY, queryText, toVectorLiteral } from "@/lib/ai/embed";
import { answerFromKnowledge } from "@/lib/ai/knowledge-answer";
import type { Database } from "@/lib/db/types";
import { cacheKey, readCache, takeAiQuota, writeCache } from "@/lib/ai/budget";
import { KNOWLEDGE_KIND_LABEL } from "@/lib/knowledge/href";
import { PROMPT_VERSION as ANSWER_PROMPT_VERSION } from "@/prompts/v2/knowledge-answer";
export { knowledgeHref } from "@/lib/knowledge/href";

export type KnowledgeHit = {
  id: string;
  kind: "overview" | "cluster" | "decision" | "feedback";
  clusterKind: string | null;
  title: string;
  question: string;
  /** Excerpt with matches marked as [[…]] (full-text hits), otherwise the start of the content. */
  snippet: string;
  /** Null for Rückkanal items (feedbackThreadId instead). */
  roundId: string | null;
  feedbackThreadId: string | null;
  questionId: string | null;
  teamId: string;
  createdAt: string;
  /** How the hit was found: by words, by meaning, or both. */
  matchedText: boolean;
  matchedMeaning: boolean;
};

export type KnowledgeSearch = {
  hits: KnowledgeHit[];
  /** "text" when the meaning-based part was not available (Gemini down or not configured). */
  mode: "hybrid" | "text";
};

/**
 * Hybrid search (ADR 013). Runs with the rights of the signed-in person: the database only
 * returns items whose original they may see. Only the query text goes to Gemini.
 */
export async function searchKnowledge(
  supabase: SupabaseClient<Database>,
  input: { organizationId: string; query: string; teamId?: string; limit?: number },
): Promise<KnowledgeSearch> {
  let embedding: string | undefined;
  try {
    const [vector] = await embedTexts([queryText(input.query)]);
    embedding = toVectorLiteral(vector);
  } catch (error) {
    console.warn("knowledge search without embedding", String(error));
  }

  const { data, error } = await supabase.rpc("search_knowledge", {
    p_organization_id: input.organizationId,
    p_query: input.query,
    p_embedding: embedding,
    p_team_id: input.teamId,
    p_min_similarity: MIN_SIMILARITY,
    p_limit: input.limit ?? 20,
  });
  if (error) throw error;

  return {
    mode: embedding ? "hybrid" : "text",
    hits: (data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      clusterKind: row.cluster_kind,
      title: row.title,
      question: row.question,
      snippet: row.matched_text ? row.snippet : row.content,
      roundId: row.round_id,
      feedbackThreadId: row.feedback_thread_id,
      questionId: row.question_id,
      teamId: row.team_id,
      createdAt: row.created_at,
      matchedText: row.matched_text,
      matchedMeaning: row.similarity !== null,
    })),
  };
}

/** The newest items of the organization (RLS applies), for the page before anyone searches. */
export async function recentKnowledge(
  supabase: SupabaseClient<Database>,
  input: { organizationId: string; teamId?: string; limit?: number },
): Promise<KnowledgeHit[]> {
  let query = supabase
    .from("knowledge_items")
    .select("id, kind, cluster_kind, title, question, content, round_id, question_id, team_id, feedback_thread_id, created_at")
    .eq("organization_id", input.organizationId)
    .order("created_at", { ascending: false })
    .limit(input.limit ?? 10);
  if (input.teamId) query = query.eq("team_id", input.teamId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    clusterKind: row.cluster_kind,
    title: row.title,
    question: row.question,
    snippet: row.content,
    roundId: row.round_id,
    feedbackThreadId: row.feedback_thread_id,
    questionId: row.question_id,
    teamId: row.team_id,
    createdAt: row.created_at,
    matchedText: false,
    matchedMeaning: false,
  }));
}

/** Splits a snippet into plain and highlighted parts ([[match]]), for safe rendering without HTML. */
export function snippetParts(snippet: string): { text: string; mark: boolean }[] {
  return snippet
    .split(/(\[\[.*?\]\])/g)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("[[") && part.endsWith("]]") ? { text: part.slice(2, -2), mark: true } : { text: part, mark: false },
    );
}

export type KnowledgeAnswer = {
  /** Statements with the hits they rely on. Empty: the store holds nothing reliable on this. */
  statements: { text: string; sources: KnowledgeHit[] }[];
  /** Every hit that was given to AsyncMeet, in order. */
  consulted: KnowledgeHit[];
  mode: KnowledgeSearch["mode"];
  model: string | null;
  promptVersion: string | null;
};

/**
 * Question with evidence (step 8c): search first, then let AsyncMeet answer only from the hits.
 * Without hits no model is called at all.
 */
export async function askKnowledge(
  supabase: SupabaseClient<Database>,
  input: {
    organizationId: string;
    question: string;
    teamId?: string;
    /** Follow-up (8d): also search for the original query, and give the model the conversation so far. */
    followUp?: { context: string; history: { question: string; answer: string }[] };
    /** Who asks, for the AI limit. */
    userId?: string;
  },
): Promise<KnowledgeAnswer> {
  const base = { organizationId: input.organizationId, teamId: input.teamId, limit: ANSWER_SOURCES };
  if (!input.followUp) {
    const search = await searchKnowledge(supabase, { ...base, query: input.question });
    return answerFromHits(supabase, input.question, search, undefined, input.userId);
  }
  // "Who evaluates that?" alone finds little: search for the follow-up and for the original query, alternating.
  const [own, context] = await Promise.all([
    searchKnowledge(supabase, { ...base, query: input.question }),
    searchKnowledge(supabase, { ...base, query: input.followUp.context }),
  ]);
  const merged = new Map<string, KnowledgeHit>();
  for (let i = 0; i < ANSWER_SOURCES; i++) {
    for (const hit of [own.hits[i], context.hits[i]]) if (hit && !merged.has(hit.id)) merged.set(hit.id, hit);
  }
  const search: KnowledgeSearch = {
    hits: [...merged.values()].slice(0, ANSWER_SOURCES),
    mode: own.mode === "hybrid" && context.mode === "hybrid" ? "hybrid" : "text",
  };
  return answerFromHits(supabase, input.question, search, input.followUp.history, input.userId);
}

/** How many of the best hits AsyncMeet reads for its answer. */
export const ANSWER_SOURCES = 8;

/**
 * AI overview (step 8d): AsyncMeet answers from the best hits of a search that already ran, so the
 * numbers in the answer match the positions in the result list. Without hits no model is called.
 */
export async function answerFromHits(
  supabase: SupabaseClient<Database>,
  question: string,
  search: KnowledgeSearch,
  history?: { question: string; answer: string }[],
  /** Who asks: counts against their AI limit. Without it (tests, jobs) no limit applies. */
  userId?: string,
): Promise<KnowledgeAnswer> {
  const hits = search.hits.slice(0, ANSWER_SOURCES);
  if (hits.length === 0) return { statements: [], consulted: [], mode: search.mode, model: null, promptVersion: null };

  // Full content for the model, not the excerpt.
  const { data: rows } = await supabase
    .from("knowledge_items")
    .select("id, content")
    .in(
      "id",
      hits.map((h) => h.id),
    );
  const content = new Map((rows ?? []).map((r) => [r.id, r.content]));
  const sources = hits.map((h, i) => ({
    id: `Q${i + 1}`,
    hit: h,
    kind: KNOWLEDGE_KIND_LABEL[h.kind],
    title: h.title,
    question: h.question,
    content: content.get(h.id) ?? h.snippet,
    date: h.createdAt.slice(0, 10),
  }));

  // Same input and exactly the same sources (ids and content) as before: reuse the answer. Whoever
  // gets this key saw the same sources, so the cached answer shows them nothing new.
  const key = cacheKey([
    ANSWER_PROMPT_VERSION,
    question.trim().toLowerCase(),
    history ?? [],
    sources.map((s) => [s.hit.id, s.content]),
  ]);
  type Cached = { statements: { text: string; sourceIds: string[] }[]; model: string; promptVersion: string };
  let answer = await readCache<Cached>(key);
  if (!answer) {
    if (userId) await takeAiQuota(userId, "knowledge");
    answer = await answerFromKnowledge(question, sources, history);
    await writeCache(key, answer);
  }
  const byId = new Map(sources.map((s) => [s.id, s.hit]));
  return {
    statements: answer.statements.map((s) => ({ text: s.text, sources: s.sourceIds.map((id) => byId.get(id)!) })),
    consulted: hits,
    mode: search.mode,
    model: answer.model,
    promptVersion: answer.promptVersion,
  };
}
