import { createHash } from "node:crypto";
import { after } from "next/server";
import { apiError, readJson } from "@/lib/api/respond";
import { triageWebRequest } from "@/lib/ai/web-request";
import { createAdminClient } from "@/lib/db/admin";
import { createAnonClient } from "@/lib/db/anon";
import { serverEnv } from "@/lib/env";
import { publicRequestSchema } from "@/lib/validation/web-request";

/**
 * POST /api/public/requests/{token} { name, company?, email, phone?, category?, message, website, consent }
 * → 201 { ok: true }. Public, no login. The honeypot `website` must stay empty; filled, the route
 * answers like a success and stores nothing. Rate limit and storage in submit_web_request().
 * After the answer, AsyncMeet adds category, urgency and a short summary.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/public/requests/[token]">) {
  const { token } = await ctx.params;
  if (!/^[0-9a-f]{24}$/.test(token)) return apiError(404, "not_found", "Dieses Formular gibt es nicht.");

  const body = await readJson(request, publicRequestSchema);
  if ("response" in body) return body.response;
  if (body.data.website) return Response.json({ ok: true }, { status: 201 });

  // Only a salted hash of the address is stored, and only for one day.
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  const salt = serverEnv().SUPABASE_SECRET_KEY ?? "cofuture";
  const clientHash = createHash("sha256").update(`${salt}:${ip}`).digest("hex");

  const supabase = createAnonClient();
  const { data: requestId, error } = await supabase.rpc("submit_web_request", {
    p_token: token,
    p_client_hash: clientHash,
    p_name: body.data.name,
    p_company: body.data.company,
    p_email: body.data.email,
    p_phone: body.data.phone,
    p_category: body.data.category,
    p_message: body.data.message,
  });
  if (error?.hint === "not_found") return apiError(404, "not_found", "Dieses Formular gibt es nicht oder es ist ausgeschaltet.");
  if (error?.hint === "rate_limited") return apiError(429, "rate_limited", "Zu viele Anfragen in kurzer Zeit. Versuch es später noch einmal.");
  if (error?.hint === "invalid_input") return apiError(400, "invalid_input", "Prüf bitte deine Angaben.");
  if (error || !requestId) return apiError(500, "submit_failed", "Die Anfrage konnte nicht gesendet werden. Versuch es später noch einmal.");

  const { data: form } = await supabase.rpc("web_form_public", { p_token: token }).maybeSingle();
  after(async () => {
    try {
      const triage = await triageWebRequest({ name: body.data.name, message: body.data.message, categories: form?.categories ?? [] });
      const admin = createAdminClient();
      const { data: current } = await admin.from("customer_requests").select("category").eq("id", requestId).single();
      await admin
        .from("customer_requests")
        .update({
          summary: triage.summary,
          urgency: triage.urgency,
          // A category the person chose stays.
          ...(current?.category ? {} : { category: triage.category }),
        })
        .eq("id", requestId);
    } catch (e) {
      console.error("web request triage failed", String(e));
    }
  });
  return Response.json({ ok: true }, { status: 201 });
}
