import { aiLimitReached, apiError, requireUserId } from "@/lib/api/respond";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { summarizeCustomer } from "@/lib/ai/customer-summary";
import { createAdminClient } from "@/lib/db/admin";
import { createClient } from "@/lib/db/server";
import { uuidSchema } from "@/lib/validation/team";

/**
 * POST /api/customers/{id}/summary → 200 { points, openItems, createdAt }. AsyncMeet summarizes the
 * timeline (newest 40 entries) with sources. One model call in the request, counted against the AI limit.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/customers/[customerId]/summary">) {
  const { customerId } = await ctx.params;
  if (!uuidSchema.safeParse(customerId).success) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  // RLS: only staff of the customer's organization get the customer and its timeline.
  const { data: customer } = await supabase.from("customers").select("id, organization_id, name, contact_name").eq("id", customerId).maybeSingle();
  if (!customer) return apiError(404, "not_found", "Den Kunden gibt es nicht.");
  const { data: events } = await supabase
    .from("customer_events")
    .select("id, kind, title, body, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(40);
  if (!events || events.length === 0) return apiError(400, "no_history", "Es gibt noch keinen Verlauf zum Zusammenfassen.");

  try {
    await takeAiQuota(auth.userId, "customer");
    const result = await summarizeCustomer({ customer: customer.name, contact: customer.contact_name, events });
    // Nothing with a valid source: keep the previous summary instead of replacing it with an empty one.
    if (result.points.length === 0) {
      return apiError(503, "no_sourced_summary", "AsyncMeet konnte keine belegte Zusammenfassung erstellen. Versuch es gleich noch einmal.");
    }
    const createdAt = new Date().toISOString();
    const { error } = await createAdminClient()
      .from("customer_summaries")
      .upsert(
        {
          customer_id: customer.id,
          organization_id: customer.organization_id,
          points: result.points,
          open_items: result.open_items,
          event_count: result.eventCount,
          model: result.model,
          prompt_version: result.promptVersion,
          created_by: auth.userId,
          created_at: createdAt,
        },
        { onConflict: "customer_id" },
      );
    if (error) throw error;
    return Response.json({ points: result.points, openItems: result.open_items, createdAt });
  } catch (error) {
    if (error instanceof AiRateLimitError) return aiLimitReached();
    console.error("customer summary failed", String(error));
    return apiError(503, "ai_unavailable", "AsyncMeet ist gerade ausgelastet. Versuch es gleich noch einmal.");
  }
}
