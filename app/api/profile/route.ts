import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { profileSchema } from "@/lib/validation/profile";

/** PATCH /api/profile { displayName, language } → 200 { displayName, language }. Own profile only (RLS). */
export async function PATCH(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, profileSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: body.data.displayName, language: body.data.language })
    .eq("id", auth.userId)
    .select("display_name, language")
    .single();
  if (error || !data) return apiError(500, "update_failed", "Das Profil konnte nicht gespeichert werden.");
  return Response.json({ displayName: data.display_name, language: data.language });
}
