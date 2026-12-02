import { aiLimitReached, apiError, requireUserId } from "@/lib/api/respond";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { createAdminClient } from "@/lib/db/admin";
import { createClient } from "@/lib/db/server";
import { writeFindings } from "@/lib/jobs/findings";
import { uuidSchema } from "@/lib/validation/team";

export const maxDuration = 120;

/**
 * POST /api/rounds/{id}/findings → 200 { count }. Starter or team lead switch on the extended analysis
 * for a closed exchange with names: AsyncMeet extracts processes, use cases, problems and requirements
 * per question, with sources. Only answers to questions the caller may see (RLS of round_answers).
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/rounds/[roundId]/findings">) {
  const { roundId } = await ctx.params;
  if (!uuidSchema.safeParse(roundId).success) return apiError(404, "not_found", "Die Runde gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const { error: modeError } = await supabase.rpc("set_round_analysis_mode", { p_round_id: roundId, p_mode: "requirements" });
  if (modeError?.code === "P0002") return apiError(404, "not_found", "Die Runde gibt es nicht.");
  if (modeError?.code === "42501") return apiError(403, "forbidden", "Das kann nur, wer die Runde gestartet hat, oder die Teamleitung.");
  if (modeError?.hint === "not_supported") return apiError(400, "not_supported", "Das geht nur bei einem Austausch mit Namen.");
  if (modeError) return apiError(500, "update_failed", "Das hat nicht geklappt.");

  const [{ data: round }, { data: questions }, { data: answers }] = await Promise.all([
    supabase.from("rounds").select("status").eq("id", roundId).single(),
    supabase.from("round_questions").select("id, body").eq("round_id", roundId).order("position"),
    supabase.from("round_answers").select("question_id, pseudonym, body").eq("round_id", roundId),
  ]);
  if (round?.status === "open") return apiError(409, "round_open", "Die Runde läuft noch. Die Auswertung folgt nach dem Schließen von selbst.");
  const inputs = (questions ?? [])
    .map((q) => ({
      questionId: q.id,
      input: {
        question: q.body,
        responses: (answers ?? [])
          .flatMap((a) => (a.question_id === q.id && a.pseudonym && a.body?.trim() ? [{ id: a.pseudonym, text: a.body }] : []))
          .sort((x, y) => x.id.localeCompare(y.id)),
      },
    }))
    .filter((i) => i.input.responses.length > 0);
  if (inputs.length === 0) return apiError(400, "no_answers", "Es gibt keine Antworten zum Auswerten.");

  try {
    await takeAiQuota(auth.userId, "findings");
    const count = await writeFindings(createAdminClient(), roundId, inputs);
    return Response.json({ count });
  } catch (error) {
    if (error instanceof AiRateLimitError) return aiLimitReached();
    console.error("findings failed", String(error));
    return apiError(503, "ai_unavailable", "AsyncMeet ist gerade ausgelastet. Versuch es gleich noch einmal.");
  }
}
