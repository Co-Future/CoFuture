"use client";

import { useLiveRefresh } from "@/lib/db/use-live-refresh";

/**
 * Keeps the Rückkanal of a team live: threads, replies, briefings and bundles arrive without a reload.
 * Replies carry no team id; RLS only delivers replies of threads you can see. Renders nothing.
 */
export function FeedbackLiveRefresh({ teamId }: { teamId: string }) {
  const team = `team_id=eq.${teamId}`;
  useLiveRefresh(`feedback:${teamId}`, [
    { table: "feedback_threads", filter: team },
    { table: "feedback_replies" },
    { table: "feedback_briefings", filter: team },
    { table: "feedback_bundles", filter: team },
  ]);
  return null;
}
