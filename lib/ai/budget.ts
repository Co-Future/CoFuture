import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/db/admin";

// Limit and cache for AI calls someone waits for. Server only: uses the secret key, because the
// tables are closed to the browser (migration 20261201120000_ai_budget.sql).

export type AiKind = "knowledge" | "bundle" | "proposal" | "email" | "customer" | "findings" | "translate";

/** Model calls per person and minute. Generous for normal use, tight enough that one person cannot use up a free tier. */
export const AI_LIMITS: Record<AiKind, number> = { knowledge: 10, bundle: 3, proposal: 5, email: 5, customer: 5, findings: 3, translate: 20 };
const WINDOW_MS = 60_000;

export class AiRateLimitError extends Error {
  constructor(public readonly kind: AiKind) {
    super(`AI limit reached for ${kind}`);
    this.name = "AiRateLimitError";
  }
}

/**
 * Counts one model call for the person. Throws AiRateLimitError when the limit of the last minute
 * is used up. Fails open: if the count cannot be read, the call goes ahead rather than blocking.
 */
export async function takeAiQuota(userId: string, kind: AiKind): Promise<void> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count, error } = await admin
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind)
    .gte("created_at", since);
  if (error) {
    console.error("ai quota not readable", error.message);
    return;
  }
  if ((count ?? 0) >= AI_LIMITS[kind]) throw new AiRateLimitError(kind);
  const { error: insertError } = await admin.from("ai_usage").insert({ user_id: userId, kind });
  if (insertError) console.error("ai quota not saved", insertError.message);
}

/** sha256 over the parts, in order. */
export function cacheKey(parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export async function readCache<T>(key: string): Promise<T | null> {
  const { data, error } = await createAdminClient().from("ai_answer_cache").select("payload").eq("key", key).maybeSingle();
  if (error) console.error("ai cache not readable", error.message);
  return (data?.payload as T | undefined) ?? null;
}

export async function writeCache(key: string, payload: unknown): Promise<void> {
  const { error } = await createAdminClient()
    .from("ai_answer_cache")
    .upsert({ key, payload: payload as never, created_at: new Date().toISOString() });
  if (error) console.error("ai cache not saved", error.message);
}
