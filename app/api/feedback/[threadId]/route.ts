import { after } from "next/server";
import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { runEmbedJobs } from "@/lib/jobs/embed";
import { feedbackStatusSchema } from "@/lib/validation/feedback";
import { uuidSchema } from "@/lib/validation/team";

/** PATCH /api/feedback/{threadId} { status } → 200. Whoever wrote it, the team lead or the organization owner. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/feedback/[threadId]">) {
  const { threadId } = await ctx.params;
  if (!uuidSchema.safeParse(threadId).success) return apiError(404, "not_found", "Den Beitrag gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, feedbackStatusSchema);
  if ("response" in body) return body.response;

  const { error } = await supabase.rpc("set_feedback_status", { p_thread_id: threadId, p_status: body.data.status });
  if (error?.code === "P0002") return apiError(404, "not_found", "Den Beitrag gibt es nicht.");
  if (error?.code === "42501")
    return apiError(403, "forbidden", "Den Status ändern kann, wer den Beitrag geschrieben hat, oder die Leitung.");
  if (error) return apiError(500, "save_failed", "Der Status konnte nicht gespeichert werden.");
  // Answered threads go into the knowledge store (trigger); the vector follows as a job.
  after(() => runEmbedJobs().catch((e) => console.error("embed after feedback", e)));
  return Response.json({ ok: true });
}

/** DELETE /api/feedback/{threadId} → 204. Whoever wrote it, until someone replies; the organization owner always. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/feedback/[threadId]">) {
  const { threadId } = await ctx.params;
  if (!uuidSchema.safeParse(threadId).success) return apiError(404, "not_found", "Den Beitrag gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const { error } = await supabase.rpc("delete_feedback", { p_thread_id: threadId });
  if (error?.code === "P0002") return apiError(404, "not_found", "Den Beitrag gibt es nicht.");
  if (error?.hint === "has_replies") return apiError(409, "has_replies", "Auf den Beitrag hat schon jemand geantwortet.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Löschen kann nur, wer den Beitrag geschrieben hat.");
  if (error) return apiError(500, "delete_failed", "Der Beitrag konnte nicht gelöscht werden.");
  return new Response(null, { status: 204 });
}
