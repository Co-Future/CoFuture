import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { chatChannelActiveSchema } from "@/lib/validation/chat";
import { uuidSchema } from "@/lib/validation/team";

/** PATCH /api/chat-channels/{id} { active } → 204. Team lead pauses or resumes a channel. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/chat-channels/[channelId]">) {
  const { channelId } = await ctx.params;
  if (!uuidSchema.safeParse(channelId).success) return apiError(404, "not_found", "Den Kanal gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, chatChannelActiveSchema);
  if ("response" in body) return body.response;

  const { error } = await supabase.rpc("set_chat_channel_active", { p_channel_id: channelId, p_active: body.data.active });
  if (error?.code === "P0002") return apiError(404, "not_found", "Den Kanal gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Kanäle ändert nur die Teamleitung.");
  if (error) return apiError(500, "update_failed", "Der Kanal konnte nicht geändert werden.");
  return new Response(null, { status: 204 });
}
