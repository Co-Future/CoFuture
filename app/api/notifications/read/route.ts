import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { markReadSchema } from "@/lib/validation/notification";

/** POST /api/notifications/read { ids? } → 200 { count }. Your own notifications only; without ids all of them. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, markReadSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: body.data.ids });
  if (error) return apiError(500, "save_failed", "Das hat nicht geklappt. Versuch es gleich noch einmal.");
  return Response.json({ count: data ?? 0 });
}
