import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { chatChannelSchema } from "@/lib/validation/chat";
import { uuidSchema } from "@/lib/validation/team";

/**
 * POST /api/teams/{teamId}/chat-channels { workspaceId, channelId, name } → 201 { id }.
 * Team lead approves a Slack channel (ADR 015). From then on its messages are stored and structured.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/teams/[teamId]/chat-channels">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, chatChannelSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("approve_chat_channel", {
    p_team_id: teamId,
    p_workspace_id: body.data.workspaceId,
    p_channel_id: body.data.channelId,
    p_name: body.data.name,
  });
  if (error?.code === "42501") return apiError(403, "forbidden", "Kanäle gibt nur die Teamleitung frei.");
  if (error?.code === "23505") return apiError(409, "channel_taken", "Dieser Kanal ist schon für ein anderes Team freigegeben.");
  if (error || !data) return apiError(500, "approve_failed", "Der Kanal konnte nicht freigegeben werden.");
  return Response.json({ id: data }, { status: 201 });
}
