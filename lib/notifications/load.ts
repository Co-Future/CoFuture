import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

export type NotificationKind = "round" | "deadline" | "summary" | "decision" | "reply" | "briefing" | "clarification" | "customer_request";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  link: string;
  createdAt: string;
  read: boolean;
};

/** Your unread notifications (RLS: only your own). */
export async function unreadNotificationCount(supabase: SupabaseClient<Database>): Promise<number> {
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

/** Your newest notifications, newest first. */
export async function loadNotifications(supabase: SupabaseClient<Database>, limit = 50): Promise<AppNotification[]> {
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((n) => ({
    id: n.id,
    kind: n.kind as NotificationKind,
    title: n.title,
    body: n.body,
    link: n.link,
    createdAt: n.created_at,
    read: n.read_at !== null,
  }));
}
