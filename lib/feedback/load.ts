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
  replies: FeedbackReply[];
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
        "id, kind, body, status, created_at, answered_at, author_id, profiles(display_name), feedback_replies(id, body, created_at, author_id, profiles(display_name))",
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
