import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { customerRequestSchema } from "@/lib/validation/customer";
import { uuidSchema } from "@/lib/validation/team";

/**
 * POST /api/customers/{id}/requests { title, body?, category?, urgency?, teamId? } → 201 { id }.
 * The database adds a timeline entry and notifies the team lead when a team is set.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/customers/[customerId]/requests">) {
  const { customerId } = await ctx.params;
  if (!uuidSchema.safeParse(customerId).success) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, customerRequestSchema);
  if ("response" in body) return body.response;

  const { data: customer } = await supabase.from("customers").select("organization_id").eq("id", customerId).maybeSingle();
  if (!customer) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const { data, error } = await supabase
    .from("customer_requests")
    .insert({
      customer_id: customerId,
      organization_id: customer.organization_id,
      title: body.data.title,
      body: body.data.body,
      category: body.data.category,
      urgency: body.data.urgency,
      team_id: body.data.teamId ?? null,
      created_by: auth.userId,
    })
    .select("id")
    .single();
  if (error?.hint === "invalid_team") return apiError(400, "invalid_team", "Das Team gehört nicht zu dieser Organisation.");
  if (error || !data) return apiError(500, "create_failed", "Die Anfrage konnte nicht angelegt werden.");
  return Response.json({ id: data.id }, { status: 201 });
}
