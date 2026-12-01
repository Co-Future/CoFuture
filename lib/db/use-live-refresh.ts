"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/db/client";
import { subscribeToChanges, type Change } from "@/lib/db/realtime";

/**
 * Refreshes the page when one of the watched tables changes (Supabase Realtime, RLS applies) and once
 * when the tab becomes visible again, e.g. after standby. At most one refresh per second.
 * name keeps the Realtime channels apart; each change gets its own channel.
 */
export function useLiveRefresh(name: string, changes: Change[]) {
  const router = useRouter();
  const last = useRef(0);
  // Stable dependency for an array literal written inline by the caller.
  const key = JSON.stringify(changes);

  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      if (now - last.current < 1_000) return;
      last.current = now;
      router.refresh();
    };
    const supabase = createClient();
    const offs = (JSON.parse(key) as Change[]).map((change) =>
      subscribeToChanges(supabase, `${name}:${change.table}`, change, refresh),
    );
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      offs.forEach((off) => off());
    };
  }, [name, key, router]);
}
