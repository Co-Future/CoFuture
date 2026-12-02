import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { statusCheckSchema } from "@/lib/validation/status";
import { uuidSchema } from "@/lib/validation/team";

/**
 * PUT /api/teams/{teamId}/status-check { questions[], weekday, time, durationHours, active, startNow }
 * → 200 { active, nextRunAt, pausedReason }. Statusrunde settings, team lead only. pg_cron starts each
 * status round at the weekday and time (Europe/Berlin); startNow starts one right away.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/teams/[teamId]/status-check">) {
  const { teamId } = await ctx.params;
  if (!uuidSchema.safeParse(teamId).success) return apiError(404, "not_found", "Das Team gibt es nicht.");

  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, statusCheckSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("set_status_check", {
    p_team_id: teamId,
    p_questions: body.data.questions,
    p_weekday: body.data.weekday,
    p_start_time: body.data.time,
    p_duration_hours: body.data.durationHours,
    p_active: body.data.active,
    p_start_now: body.data.startNow,
  });
  if (error?.code === "42501") return apiError(403, "forbidden", "Die Statusrunde richtet die Teamleitung ein.");
  if (error?.hint === "invalid_questions") return apiError(400, "invalid_questions", "1 bis 5 Fragen mit je 3 bis 300 Zeichen.");
  if (error?.hint === "invalid_schedule") return apiError(400, "invalid_schedule", "Prüf Wochentag und Dauer.");
  if (error || !data) return apiError(500, "save_failed", "Die Einstellungen konnten nicht gespeichert werden.");
  return Response.json({ active: data.active, nextRunAt: data.next_run_at, pausedReason: data.paused_reason });
}
