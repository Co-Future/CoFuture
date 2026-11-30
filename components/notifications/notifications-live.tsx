"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/db/client";
import { subscribeToChanges } from "@/lib/db/realtime";

/** Refreshes the page when a notification for you arrives or is read elsewhere. RLS: only your own. Renders nothing. */
export function NotificationsLive({ userId }: { userId: string }) {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      if (now - last.current < 1_000) return;
      last.current = now;
      router.refresh();
    };
    return subscribeToChanges(
      createClient(),
      `notifications:${userId}`,
      { table: "notifications", filter: `user_id=eq.${userId}` },
      refresh,
    );
  }, [router, userId]);
  return null;
}
