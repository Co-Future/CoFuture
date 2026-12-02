import { apiError, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { uuidSchema } from "@/lib/validation/team";

/** DELETE /api/agenda/{id} → 204. Own point, or starter or team lead, while the meeting is planned. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/agenda/[itemId]">) {
  const { itemId } = await ctx.params;
  if (!uuidSchema.safeParse(itemId).success) return apiError(404, "not_found", "Den Punkt gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const { data, error } = await supabase.from("meeting_agenda_items").delete().eq("id", itemId).select("id");
  if (error) return apiError(500, "delete_failed", "Der Punkt konnte nicht gelöscht werden.");
  if (!data?.length) return apiError(403, "forbidden", "Diesen Punkt kannst du nicht löschen.");
  return new Response(null, { status: 204 });
}
