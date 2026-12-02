import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { agendaItemSchema } from "@/lib/validation/meeting";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/meetings/{id}/agenda { body } → 201 { id }. Everyone in the team, while the meeting is planned. */
export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[meetingId]/agenda">) {
  const { meetingId } = await ctx.params;
  if (!uuidSchema.safeParse(meetingId).success) return apiError(404, "not_found", "Die Besprechung gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, agendaItemSchema);
  if ("response" in body) return body.response;
  const { data, error } = await supabase
    .from("meeting_agenda_items")
    .insert({ meeting_id: meetingId, body: body.data.body, added_by: auth.userId })
    .select("id")
    .single();
  if (error?.code === "42501") return apiError(409, "closed", "Die Tagesordnung lässt sich nur vor der Auswertung ergänzen.");
  if (error || !data) return apiError(500, "create_failed", "Der Punkt konnte nicht gespeichert werden.");
  return Response.json({ id: data.id }, { status: 201 });
}
