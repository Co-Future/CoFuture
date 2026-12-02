import { apiError, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { uuidSchema } from "@/lib/validation/team";

/** DELETE /api/meetings/{id} → 204. Starter or team lead; removes agenda, transcript and protocol. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/meetings/[meetingId]">) {
  const { meetingId } = await ctx.params;
  if (!uuidSchema.safeParse(meetingId).success) return apiError(404, "not_found", "Die Besprechung gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const { data, error } = await supabase.from("meetings").delete().eq("id", meetingId).select("id");
  if (error) return apiError(500, "delete_failed", "Die Besprechung konnte nicht gelöscht werden.");
  if (!data?.length) return apiError(403, "forbidden", "Löschen kann nur, wer die Besprechung angelegt hat, oder die Teamleitung.");
  return new Response(null, { status: 204 });
}
