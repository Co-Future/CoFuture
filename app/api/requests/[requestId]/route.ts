import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { customerRequestUpdateSchema } from "@/lib/validation/customer";
import { uuidSchema } from "@/lib/validation/team";

/** PATCH /api/requests/{id} { status?, teamId? } → 200 { id, status, teamId }. Changes go into the customer's timeline. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/requests/[requestId]">) {
  const { requestId } = await ctx.params;
  if (!uuidSchema.safeParse(requestId).success) return apiError(404, "not_found", "Die Anfrage gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, customerRequestUpdateSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase
    .from("customer_requests")
    .update({
      ...(body.data.status ? { status: body.data.status } : {}),
      ...(body.data.teamId !== undefined ? { team_id: body.data.teamId } : {}),
    })
    .eq("id", requestId)
    .select("id, status, team_id")
    .maybeSingle();
  if (error?.hint === "invalid_team") return apiError(400, "invalid_team", "Das Team gehört nicht zu dieser Organisation.");
  if (error) return apiError(500, "update_failed", "Die Änderung konnte nicht gespeichert werden.");
  if (!data) return apiError(404, "not_found", "Die Anfrage gibt es nicht.");
  return Response.json({ id: data.id, status: data.status, teamId: data.team_id });
}
