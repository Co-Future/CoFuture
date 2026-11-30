import { apiError, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { uuidSchema } from "@/lib/validation/team";

/** DELETE /api/briefings/{briefingId} → 204. Whoever wrote it or the organization owner; questions on it stay. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/briefings/[briefingId]">) {
  const { briefingId } = await ctx.params;
  if (!uuidSchema.safeParse(briefingId).success) return apiError(404, "not_found", "Das Briefing gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const { error } = await supabase.rpc("delete_briefing", { p_briefing_id: briefingId });
  if (error?.code === "P0002") return apiError(404, "not_found", "Das Briefing gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Löschen kann, wer das Briefing geschrieben hat.");
  if (error) return apiError(500, "delete_failed", "Das Briefing konnte nicht gelöscht werden.");
  return new Response(null, { status: 204 });
}
