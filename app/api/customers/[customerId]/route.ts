import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { customerSchema } from "@/lib/validation/customer";
import { uuidSchema } from "@/lib/validation/team";

/** PATCH /api/customers/{id} { name, contactName?, email?, phone?, notes? } → 200 { id }. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/customers/[customerId]">) {
  const { customerId } = await ctx.params;
  if (!uuidSchema.safeParse(customerId).success) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, customerSchema);
  if ("response" in body) return body.response;

  const { data, error } = await supabase
    .from("customers")
    .update({
      name: body.data.name,
      contact_name: body.data.contactName,
      email: body.data.email,
      phone: body.data.phone,
      notes: body.data.notes,
    })
    .eq("id", customerId)
    .select("id")
    .maybeSingle();
  if (error) return apiError(500, "update_failed", "Die Änderung konnte nicht gespeichert werden.");
  if (!data) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  return Response.json({ id: data.id });
}

/**
 * DELETE /api/customers/{id} → 204. Removes the customer with all requests, timeline entries and the
 * summary. Only organization owners.
 */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/customers/[customerId]">) {
  const { customerId } = await ctx.params;
  if (!uuidSchema.safeParse(customerId).success) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const { data, error } = await supabase.from("customers").delete().eq("id", customerId).select("id");
  if (error) return apiError(500, "delete_failed", "Der Kunde konnte nicht gelöscht werden.");
  if (!data || data.length === 0) return apiError(403, "forbidden", "Kunden löscht nur, wer die Organisation verwaltet.");
  return new Response(null, { status: 204 });
}
