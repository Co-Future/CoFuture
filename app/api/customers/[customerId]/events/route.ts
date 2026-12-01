import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { customerEventSchema } from "@/lib/validation/customer";
import { uuidSchema } from "@/lib/validation/team";

/** POST /api/customers/{id}/events { kind: "note" | "email", title, body } → 201 { id }. Note or saved e-mail summary in the timeline. */
export async function POST(request: Request, ctx: RouteContext<"/api/customers/[customerId]/events">) {
  const { customerId } = await ctx.params;
  if (!uuidSchema.safeParse(customerId).success) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, customerEventSchema);
  if ("response" in body) return body.response;

  const { data: customer } = await supabase.from("customers").select("organization_id").eq("id", customerId).maybeSingle();
  if (!customer) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const { data, error } = await supabase
    .from("customer_events")
    .insert({
      customer_id: customerId,
      organization_id: customer.organization_id,
      kind: body.data.kind,
      title: body.data.title,
      body: body.data.body,
      created_by: auth.userId,
    })
    .select("id")
    .single();
  if (error || !data) return apiError(500, "create_failed", "Der Eintrag konnte nicht gespeichert werden.");
  return Response.json({ id: data.id }, { status: 201 });
}
