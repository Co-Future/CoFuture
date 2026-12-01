import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { getCurrentOrganization } from "@/lib/organizations/current";
import { webFormSchema } from "@/lib/validation/web-request";

/**
 * PUT /api/web-form { active, defaultTeamId, intro, categories[], newToken } → 200 { token, active }.
 * Request form of the selected organization, owners only. newToken makes old links stop working.
 */
export async function PUT(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, webFormSchema);
  if ("response" in body) return body.response;

  const org = await getCurrentOrganization(auth.userId);
  if (!org) return apiError(403, "forbidden", "Wähl zuerst eine Organisation.");
  const { data, error } = await supabase.rpc("set_web_form", {
    p_organization_id: org.id,
    p_active: body.data.active,
    p_default_team_id: body.data.defaultTeamId as string,
    p_intro: body.data.intro,
    p_categories: body.data.categories,
    p_new_token: body.data.newToken,
  });
  if (error?.code === "42501") return apiError(403, "forbidden", "Das Anfrageformular richten Inhaber der Organisation ein.");
  if (error?.hint === "invalid_team") return apiError(400, "invalid_team", "Das Team gehört nicht zu dieser Organisation.");
  if (error?.hint === "invalid_categories") return apiError(400, "invalid_categories", "1 bis 8 Kategorien mit höchstens 40 Zeichen.");
  if (error || !data) return apiError(500, "save_failed", "Die Einstellungen konnten nicht gespeichert werden.");
  return Response.json({ token: data.token, active: data.active });
}
