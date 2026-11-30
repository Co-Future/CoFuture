"use client";

import { useLiveRefresh } from "@/lib/db/use-live-refresh";

/** Refreshes the page when a notification for you arrives or is read elsewhere. RLS: only your own. Renders nothing. */
export function NotificationsLive({ userId }: { userId: string }) {
  useLiveRefresh(`notifications:${userId}`, [{ table: "notifications", filter: `user_id=eq.${userId}` }]);
  return null;
}
