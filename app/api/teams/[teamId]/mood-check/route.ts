import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { moodCheckSchema } from "@/lib/validation/mood";
import { uuidSchema } from "@/lib/validation/team";

/**
 * PUT /api/teams/{teamId}/mood-check { question, cadence, durationDays, active } → 200 { active, nextRunAt, pausedReason }.
 * Stimmungsbild settings, team lead only. Switching it on starts an anonymous scale poll right away
 * if none is open; pg_cron starts the next ones. Fewer than 5 people: it stays paused (pausedReason).
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/teams/[teamId]/mood-check">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, moodCheckSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("set_mood_check", {
    p_team_id: teamId,
    p_question: body.data.question,
    p_cadence: body.data.cadence,
    p_duration_days: body.data.durationDays,
    p_active: body.data.active,
  });
  if (error?.code === "42501") return apiError(403, "forbidden", "Das Stimmungsbild richtet die Teamleitung ein.");
  if (error?.hint === "invalid_duration") return apiError(400, "invalid_duration", "Ein Stimmungsbild schließt, bevor das nächste beginnt.");
  if (error?.hint === "invalid_question") return apiError(400, "invalid_question", "Die Frage braucht 3 bis 200 Zeichen.");
  if (error || !data) return apiError(500, "save_failed", "Die Einstellungen konnten nicht gespeichert werden.");
  return Response.json({ active: data.active, nextRunAt: data.next_run_at, pausedReason: data.paused_reason });
}
