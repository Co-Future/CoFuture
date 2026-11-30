import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { createFeedbackSchema } from "@/lib/validation/feedback";
import { uuidSchema } from "@/lib/validation/team";

/**
 * POST /api/teams/{teamId}/feedback { body, kind?, anonymous?, briefingId? } → 201 { id }.
 * A question or hint to the team (Rückkanal). Anonymous: nobody sees who wrote it, the lead included.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/teams/[teamId]/feedback">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, createFeedbackSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("create_feedback", {
    p_team_id: teamId,
    p_body: body.data.body,
    p_kind: body.data.kind,
    p_anonymous: body.data.anonymous,
    p_briefing_id: body.data.briefingId,
  });
  if (error?.hint === "invalid_briefing") return apiError(400, "invalid_briefing", "Das Briefing gehört nicht zu diesem Team.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Schreiben können Mitglieder des Teams, Gäste nicht.");
  if (error || !data) return apiError(500, "create_failed", "Der Beitrag konnte nicht gespeichert werden.");
  return Response.json({ id: data }, { status: 201 });
}
