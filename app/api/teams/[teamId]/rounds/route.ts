import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { createAnyRoundSchema, type CreateAnyRoundInput } from "@/lib/validation/round";
import { uuidSchema } from "@/lib/validation/team";

/** Questions in the shape create_round() expects. Who is asked depends on the form. */
function questionsFor(input: CreateAnyRoundInput) {
  switch (input.form) {
    case "exchange":
      return input.questions.map((q) => ({ body: q.body, targets: q.targets, asks_starter: q.asksStarter }));
    case "question":
      return input.questions.map((q) => ({ body: q.body, targets: q.targets }));
    case "poll":
      return input.questions.map((q) => ({
        body: q.body,
        answer_type: q.answerType,
        ...("options" in q ? { options: q.options } : {}),
        targets: input.targets,
        asks_starter: input.asksStarter,
      }));
    case "vote":
      return input.questions.map((q) => ({ body: q.body }));
  }
}

/**
 * POST /api/teams/{teamId}/rounds { form?, questions, … } → 201 { id }. Fields per form: docs/api.md.
 * Starts a question, exchange (default), poll or vote in one step. Team members except guests.
 * The database stores who is asked.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/teams/[teamId]/rounds">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, createAnyRoundSchema);
  if ("response" in body) return body.response;

  const input = body.data;
  const { data, error } = await supabase.rpc("create_round", {
    p_team_id: teamId,
    p_form: input.form,
    p_questions: questionsFor(input),
    p_deadline: "deadline" in input ? input.deadline : undefined,
    p_context: input.form === "exchange" ? input.context : undefined,
    p_parent_round_id: input.parentRoundId,
    p_majority: input.form === "vote" ? input.majority : undefined,
    p_quorum_percent: input.form === "vote" ? input.quorumPercent : undefined,
    p_anonymous: input.form === "question" ? undefined : input.anonymous,
  });

  if (error?.hint === "invalid_parent") return apiError(400, "invalid_parent", "Die vorherige Runde gehört nicht zu diesem Team.");
  if (error?.hint === "parent_open") return apiError(409, "parent_open", "Die vorherige Runde läuft noch. Warte, bis sie geschlossen ist.");
  if (error?.hint === "too_few_for_anonymous")
    return apiError(400, "too_few_for_anonymous", "Anonym geht erst ab 5 gefragten Personen. Starte die Runde mit Namen oder frag mehr Personen.");
  if (error?.hint === "anonymous_same_people")
    return apiError(400, "anonymous_same_people", "In einer anonymen Runde gehen alle Fragen an dieselben Personen.");
  if (error?.hint === "anonymous_not_allowed") return apiError(400, "anonymous_not_allowed", "Eine Frage an einzelne Personen ist nie anonym.");
  if (error?.hint === "invalid_target") return apiError(400, "invalid_target", "Wähl Personen aus dem Team aus. Eine Frage geht nur an andere, eine Runde braucht mindestens eine gefragte Person.");
  if (error?.hint === "invalid_deadline") return apiError(400, "invalid_deadline", "Die Frist muss in der Zukunft liegen.");
  if (error?.hint === "invalid_options") return apiError(400, "invalid_options", "Gib 2 bis 10 verschiedene Antworten vor.");
  if (error?.hint === "invalid_vote_rules") return apiError(400, "invalid_vote_rules", "Eine Abstimmung braucht eine Mehrheitsregel und eine Mindestbeteiligung.");
  if (error?.hint === "invalid_questions") return apiError(400, "invalid_questions", "Die Fragen passen nicht zu dieser Form.");
  if (error?.code === "42501") return apiError(403, "forbidden", "Nur Mitglieder des Teams können eine Runde starten, Gäste nicht.");
  if (error || !data) return apiError(500, "create_failed", "Die Runde konnte nicht gestartet werden.");
  // Extended analysis only for exchanges with names; failure here does not undo the start.
  if (input.form === "exchange" && input.analysisMode === "requirements" && !input.anonymous) {
    const { error: modeError } = await supabase.rpc("set_round_analysis_mode", { p_round_id: data, p_mode: "requirements" });
    if (modeError) console.error("analysis mode not set", modeError.message);
  }
  return Response.json({ id: data }, { status: 201 });
}
