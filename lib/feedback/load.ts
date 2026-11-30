import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import type { FeedbackKind } from "@/lib/validation/feedback";

export type FeedbackReply = {
  id: string;
  body: string;
  createdAt: string;
  authorName: string;
  /** The reply comes from a team lead. */
  fromLead: boolean;
  isOwn: boolean;
};

export type FeedbackThread = {
  id: string;
  kind: FeedbackKind;
  body: string;
  status: "open" | "answered";
  createdAt: string;
  answeredAt: string | null;
  /** Display name, or null when the thread was sent anonymously. */
  authorName: string | null;
  /** You wrote it (also when anonymous; only you can see that). */
  isOwn: boolean;
  /** The briefing this question refers to (9b). */
  briefing: { id: string; title: string } | null;
  replies: FeedbackReply[];
};

export type Briefing = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  authorName: string;
  isOwn: boolean;
  questionCount: number;
  openCount: number;
};

export type FeedbackBundle = {
  groups: { title: string; summary: string; threads: { id: string; body: string; status: "open" | "answered" }[] }[];
  threadCount: number;
  createdAt: string;
  /** Open threads written after the bundle was made. */
  newSince: number;
};

/**
 * All threads of a team with their replies, newest first. RLS limits this to teams you are in.
 * Ownership of anonymous threads comes from feedback_owners, which only returns your own rows.
 */
export async function loadTeamFeedback(
  supabase: SupabaseClient<Database>,
  teamId: string,
  userId: string,
): Promise<FeedbackThread[]> {
  const [{ data: threads }, { data: leads }] = await Promise.all([
    supabase
      .from("feedback_threads")
      .select(
        "id, kind, body, status, created_at, answered_at, author_id, briefing_id, profiles(display_name), feedback_briefings(id, title), feedback_replies(id, body, created_at, author_id, profiles(display_name))",
      )
      .eq("team_id", teamId)
      .order("created_at", { ascending: false }),
    supabase.from("team_members").select("user_id").eq("team_id", teamId).eq("role", "lead"),
  ]);
  const rows = threads ?? [];
  if (rows.length === 0) return [];

  const { data: owned } = await supabase
    .from("feedback_owners")
    .select("thread_id")
    .in(
      "thread_id",
      rows.map((t) => t.id),
    );
  const mine = new Set((owned ?? []).map((o) => o.thread_id));
  const leadIds = new Set((leads ?? []).map((l) => l.user_id));

  return rows.map((t) => ({
    id: t.id,
    kind: t.kind,
    body: t.body,
    status: t.status,
    createdAt: t.created_at,
    answeredAt: t.answered_at,
    authorName: t.author_id ? (t.profiles?.display_name ?? "Unbekannt") : null,
    isOwn: mine.has(t.id),
    briefing: t.feedback_briefings ? { id: t.feedback_briefings.id, title: t.feedback_briefings.title } : null,
    replies: [...(t.feedback_replies ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((r) => ({
        id: r.id,
        body: r.body,
        createdAt: r.created_at,
        authorName: r.profiles?.display_name ?? "Unbekannt",
        fromLead: r.author_id ? leadIds.has(r.author_id) : false,
        isOwn: r.author_id === userId,
      })),
  }));
}

/** Briefings of a team, newest first, with how many questions refer to each. */
export async function loadBriefings(
  supabase: SupabaseClient<Database>,
  teamId: string,
  userId: string,
  threads: FeedbackThread[],
): Promise<Briefing[]> {
  const { data } = await supabase
    .from("feedback_briefings")
    .select("id, title, body, created_at, author_id, profiles(display_name)")
    .eq("team_id", teamId)
    .order("created_at", { ascending: false });
  return (data ?? []).map((b) => {
    const questions = threads.filter((t) => t.briefing?.id === b.id);
    return {
      id: b.id,
      title: b.title,
      body: b.body,
      createdAt: b.created_at,
      authorName: b.profiles?.display_name ?? "Unbekannt",
      isOwn: b.author_id === userId,
      questionCount: questions.length,
      openCount: questions.filter((t) => t.status === "open").length,
    };
  });
}

type StoredGroup = { title: string; summary: string; thread_ids: string[] };

/** The stored bundle of a team, with the current text and status of each thread. Threads deleted since drop out. */
export async function loadBundle(
  supabase: SupabaseClient<Database>,
  teamId: string,
  threads: FeedbackThread[],
): Promise<FeedbackBundle | null> {
  const { data } = await supabase
    .from("feedback_bundles")
    .select("groups, thread_count, created_at")
    .eq("team_id", teamId)
    .maybeSingle();
  if (!data) return null;
  const byId = new Map(threads.map((t) => [t.id, t]));
  const groups = ((data.groups ?? []) as StoredGroup[])
    .map((g) => ({
      title: g.title,
      summary: g.summary,
      threads: g.thread_ids.flatMap((id) => {
        const t = byId.get(id);
        return t ? [{ id: t.id, body: t.body, status: t.status }] : [];
      }),
    }))
    .filter((g) => g.threads.length >= 2);
  return {
    groups,
    threadCount: data.thread_count,
    createdAt: data.created_at,
    newSince: threads.filter((t) => t.status === "open" && Date.parse(t.createdAt) > Date.parse(data.created_at)).length,
  };
}
