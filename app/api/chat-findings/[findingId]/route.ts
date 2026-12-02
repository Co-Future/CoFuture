import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { chatFindingReviewSchema } from "@/lib/validation/chat";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/chat-findings/{id} { status: "confirmed" | "dismissed" } → 204. Anyone in the team except guests. */
export async function POST(request: Request, ctx: RouteContext<"/api/chat-findings/[findingId]">) {
  const { findingId } = await ctx.params;
  if (!uuidSchema.safeParse(findingId).success) return apiError(404, "not_found", "Den Punkt gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, chatFindingReviewSchema);
  if ("response" in body) return body.response;

  const { error } = await supabase.rpc("review_chat_finding", { p_finding_id: findingId, p_status: body.data.status });
  if (error?.code === "P0002") return apiError(404, "not_found", "Den Punkt gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Gäste bestätigen keine Punkte.");
  if (error) return apiError(500, "review_failed", "Der Punkt konnte nicht gespeichert werden.");
  return new Response(null, { status: 204 });
}
