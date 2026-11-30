import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { createBriefingSchema } from "@/lib/validation/feedback";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/teams/{teamId}/briefings { title, body } → 201 { id }. Team lead or organization owner. */
export async function POST(request: Request, ctx: RouteContext<"/api/teams/[teamId]/briefings">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, createBriefingSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("create_briefing", {
    p_team_id: teamId,
    p_title: body.data.title,
    p_body: body.data.body,
  });
  if (error?.code === "P0002") return apiError(404, "not_found", "Das Team gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Briefings schreibt die Leitung des Teams.");
  if (error || !data) return apiError(500, "create_failed", "Das Briefing konnte nicht gespeichert werden.");
  return Response.json({ id: data }, { status: 201 });
}
