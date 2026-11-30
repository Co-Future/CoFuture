"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/db/client";
import { subscribeToChanges } from "@/lib/db/realtime";

/**
 * Keeps the Rückkanal of a team live: threads, replies, briefings and bundles arrive without a reload.
 * RLS limits the events to teams you are in. Renders nothing.
 */
export function FeedbackLiveRefresh({ teamId }: { teamId: string }) {
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      if (now - last.current < 1_000) return;
      last.current = now;
      router.refresh();
    };
    const supabase = createClient();
    const offThreads = subscribeToChanges(
      supabase,
      `feedback:threads:${teamId}`,
      { table: "feedback_threads", filter: `team_id=eq.${teamId}` },
      refresh,
    );
    // Replies carry no team id; RLS only delivers replies of threads you can see.
    const offReplies = subscribeToChanges(supabase, `feedback:replies:${teamId}`, { table: "feedback_replies" }, refresh);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const offBriefings = subscribeToChanges(
      supabase,
      `feedback:briefings:${teamId}`,
      { table: "feedback_briefings", filter: `team_id=eq.${teamId}` },
      refresh,
    );
    const offBundles = subscribeToChanges(
      supabase,
      `feedback:bundles:${teamId}`,
      { table: "feedback_bundles", filter: `team_id=eq.${teamId}` },
      refresh,
    );
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      offThreads();
      offReplies();
      offBriefings();
      offBundles();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, teamId]);

  return null;
}
