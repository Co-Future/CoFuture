import { apiError, requireUserId } from "@/lib/api/respond";
import { createAdminClient } from "@/lib/db/admin";
import { createClient } from "@/lib/db/server";
import { structureChatChannel } from "@/lib/jobs/chat";
import { uuidSchema } from "@/lib/validation/team";

export const maxDuration = 60;

/**
 * POST /api/chat-channels/{id}/process → 200 { messages, findings }. Structures waiting messages now instead of
 * after the two-minute batch. Anyone in the team except guests.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/chat-channels/[channelId]/process">) {
  const { channelId } = await ctx.params;
  if (!uuidSchema.safeParse(channelId).success) return apiError(404, "not_found", "Den Kanal gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  // RLS: only visible to the team.
  const { data: channel } = await supabase.from("chat_channels").select("id, team_id").eq("id", channelId).maybeSingle();
  if (!channel) return apiError(404, "not_found", "Den Kanal gibt es nicht.");
  const { data: guest } = await supabase.rpc("is_guest_for_team", { p_team_id: channel.team_id });
  if (guest) return apiError(403, "forbidden", "Gäste starten keine Auswertung.");

  try {
    return Response.json(await structureChatChannel(createAdminClient(), channel.id));
  } catch (error) {
    console.error("chat structuring failed", { channelId, error: String(error).slice(0, 300) });
    return apiError(503, "structuring_failed", "AsyncMeet ist gerade ausgelastet. Versuch es gleich noch einmal.");
  }
}
