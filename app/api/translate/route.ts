import { z } from "zod";
import { aiLimitReached, apiError, readJson, requireUserId } from "@/lib/api/respond";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { MAX_TRANSLATE_CHARS, MAX_TRANSLATE_TEXTS, translateTexts } from "@/lib/ai/translate";
import { createClient } from "@/lib/db/server";
import { LANGUAGE_CODES, type Language } from "@/lib/languages";

const schema = z.object({
  texts: z
    .array(z.string().max(4000))
    .min(1)
    .max(MAX_TRANSLATE_TEXTS)
    .refine((t) => t.join("").length <= MAX_TRANSLATE_CHARS, "Zu viel Text auf einmal."),
});

/**
 * POST /api/translate { texts[] } → 200 { language, translations: (string | null)[] }. Into the caller's
 * preferred language (profiles.language). Only translates texts the page already shows to this person;
 * the cache is keyed by text, so nobody gets text they did not send. Counts against the AI limit
 * only when something new goes to the model.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const auth = await requireUserId(supabase);
  if ("response" in auth) return auth.response;
  const body = await readJson(request, schema);
  if ("response" in body) return body.response;

  const { data: profile } = await supabase.from("profiles").select("language").eq("id", auth.userId).single();
  const language = (LANGUAGE_CODES as string[]).includes(profile?.language ?? "") ? (profile!.language as Language) : "de";
  if (language === "de") return Response.json({ language, translations: body.data.texts.map(() => null) });

  try {
    await takeAiQuota(auth.userId, "translate");
    return Response.json({ language, translations: await translateTexts(body.data.texts, language) });
  } catch (error) {
    if (error instanceof AiRateLimitError) return aiLimitReached();
    console.error("translate failed", String(error));
    return apiError(503, "ai_unavailable", "Die Übersetzung ist gerade nicht möglich. Das Original steht da.");
  }
}
