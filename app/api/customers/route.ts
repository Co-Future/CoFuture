import { apiError, readJson, requireUserId } from "@/lib/api/respond";
import { createClient } from "@/lib/db/server";
import { getCurrentOrganization } from "@/lib/organizations/current";
import { customerSchema } from "@/lib/validation/customer";

/** POST /api/customers { name, contactName?, email?, phone?, notes? } → 201 { id }. In the selected organization, not for guests. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, customerSchema);
  if ("response" in body) return body.response;

  const org = await getCurrentOrganization(auth.userId);
  if (!org || org.role === "guest") return apiError(403, "forbidden", "Kunden legen nur Mitglieder einer Organisation an.");

  const { data, error } = await supabase
    .from("customers")
    .insert({
      organization_id: org.id,
      name: body.data.name,
      contact_name: body.data.contactName,
      email: body.data.email,
      phone: body.data.phone,
      notes: body.data.notes,
      created_by: auth.userId,
    })
    .select("id")
    .single();
  if (error || !data) return apiError(500, "create_failed", "Der Kunde konnte nicht angelegt werden.");
  return Response.json({ id: data.id }, { status: 201 });
}
