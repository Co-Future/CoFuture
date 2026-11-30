import { after } from "next/server";
import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { runEmbedJobs } from "@/lib/jobs/embed";
import { feedbackReplySchema } from "@/lib/validation/feedback";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/feedback/{threadId}/replies { body } → 201 { id }. Anyone in the team answers, with their name. */
export async function POST(request: Request, ctx: RouteContext<"/api/feedback/[threadId]/replies">) {
  const { threadId } = await ctx.params;
  if (!uuidSchema.safeParse(threadId).success) return apiError(404, "not_found", "Den Beitrag gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, feedbackReplySchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("reply_feedback", { p_thread_id: threadId, p_body: body.data.body });
  if (error?.code === "P0002") return apiError(404, "not_found", "Den Beitrag gibt es nicht.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Gäste können hier nicht antworten.");
  if (error || !data) return apiError(500, "create_failed", "Die Antwort konnte nicht gespeichert werden.");
  // Answered threads go into the knowledge store (trigger); the vector follows as a job.
  after(() => runEmbedJobs().catch((e) => console.error("embed after feedback", e)));
  return Response.json({ id: data }, { status: 201 });
}
