import { aiLimitReached, apiError, requireUserId } from "@/lib/api/respond";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { bundleFeedback, MAX_BUNDLE_POSTS } from "@/lib/ai/feedback-bundle";
import { createClient } from "@/lib/db/server";
import { uuidSchema } from "@/lib/validation/team";

export const maxDuration = 60;

/**
 * POST /api/teams/{teamId}/feedback/bundle → 200 { groups, threadCount }.
 * AsyncMeet bundles similar open questions and hints. Only the texts go to the model, no names.
 * The result is stored per team, so everyone sees the same bundles. Members, no guests.
 * One short call in the request (like the decision proposal).
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/teams/[teamId]/feedback/bundle">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const [{ data: team }, { data: isGuest }] = await Promise.all([
    supabase.from("teams").select("id").eq("id", teamId).maybeSingle(),
    supabase.rpc("is_guest_for_team", { p_team_id: teamId }),
  ]);
  if (!team) return apiError(404, "not_found", "Das Team gibt es nicht.");
  if (isGuest) return apiError(403, "forbidden", "Bündeln können Mitglieder des Teams, Gäste nicht.");

  // RLS: threads of teams you are in.
  const { data: threads } = await supabase
    .from("feedback_threads")
    .select("id, kind, body")
    .eq("team_id", teamId)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(MAX_BUNDLE_POSTS);
  const posts = (threads ?? []).map((t) => ({ threadId: t.id, kind: t.kind, body: t.body }));

  let result: { groups: { title: string; summary: string; thread_ids: string[] }[]; provider: string | null; model: string | null; promptVersion: string | null } = {
    groups: [],
    provider: null,
    model: null,
    promptVersion: null,
  };
  if (posts.length >= 2) {
    try {
      await takeAiQuota(auth.userId, "bundle");
      result = await bundleFeedback(posts);
    } catch (error) {
      if (error instanceof AiRateLimitError) return aiLimitReached();
      console.error("feedback bundle failed", String(error));
      return apiError(503, "bundle_failed", "AsyncMeet ist gerade ausgelastet. Versuch es gleich noch einmal.");
    }
  }

  const { error } = await supabase.rpc("save_feedback_bundle", {
    p_team_id: teamId,
    p_groups: result.groups,
    p_thread_count: posts.length,
    p_provider: result.provider ?? "",
    p_model: result.model ?? "",
    p_prompt_version: result.promptVersion ?? "",
  });
  if (error?.code === "42501") return apiError(403, "forbidden", "Bündeln können Mitglieder des Teams, Gäste nicht.");
  if (error) return apiError(500, "save_failed", "Die Themen konnten nicht gespeichert werden.");
  return Response.json({ groups: result.groups, threadCount: posts.length });
}
