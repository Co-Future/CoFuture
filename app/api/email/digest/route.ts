import { aiLimitReached, apiError, readJson, requireUserId } from "@/lib/api/respond";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { digestEmail } from "@/lib/ai/email-digest";
import { createClient } from "@/lib/db/server";
import { limitThread, splitThread } from "@/lib/email/parse";
import { emailDigestSchema } from "@/lib/validation/email";

export const maxDuration = 60;

/**
 * POST /api/email/digest { text, intent? } → 200 { summary, openQuestions, deadlines, replyDraft, messages, model, promptVersion }.
 * Reads a pasted thread or an .eml, and lets AsyncMeet summarise it. Nothing is stored. Only
 * pseudonymized texts go to the model (lib/email/parse.ts). One short call in the request.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;

  const body = await readJson(request, emailDigestSchema);
  if ("response" in body) return body.response;

  const messages = limitThread(splitThread(body.data.text));
  if (messages.length === 0) return apiError(400, "empty_thread", "In dem Text steht keine Nachricht.");

  try {
    await takeAiQuota(auth.userId, "email");
    return Response.json(await digestEmail(messages, body.data.intent || undefined));
  } catch (error) {
    if (error instanceof AiRateLimitError) return aiLimitReached();
    console.error("email digest failed", String(error));
    return apiError(503, "digest_failed", "AsyncMeet ist gerade ausgelastet. Versuch es gleich noch einmal.");
  }
}
