import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { meetingSchema } from "@/lib/validation/meeting";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/teams/{teamId}/meetings { title, scheduledAt? } → 201 { id }. Members of the team, no guests. */
export async function POST(request: Request, ctx: RouteContext<"/api/teams/[teamId]/meetings">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, meetingSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase
    .from("meetings")
    .insert({ team_id: teamId, title: body.data.title, scheduled_at: body.data.scheduledAt ?? null, created_by: auth.userId })
    .select("id")
    .single();
  if (error?.code === "42501") return apiError(403, "forbidden", "Besprechungen legen nur Mitglieder des Teams an, Gäste nicht.");
  if (error || !data) return apiError(500, "create_failed", "Die Besprechung konnte nicht angelegt werden.");
  return Response.json({ id: data.id }, { status: 201 });
}
