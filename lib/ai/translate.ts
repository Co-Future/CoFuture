import { createHash } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/db/admin";
import { LANGUAGE_NAMES_EN, type Language } from "@/lib/languages";
import { buildUserPrompt, PROMPT_VERSION, systemPrompt } from "@/prompts/v1/translate";
import { generateStructured } from "./llm";

// Translations for Mehrsprachigkeit. Cached by text hash and language (text_translations, server only).

const schema = z.object({ translations: z.array(z.string()) });
const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["translations"],
  properties: { translations: { type: "array", items: { type: "string" } } },
} as const;

export const MAX_TRANSLATE_TEXTS = 40;
export const MAX_TRANSLATE_CHARS = 12_000;

export const hashText = (text: string) => createHash("sha256").update(text).digest("hex");

/** Translations in input order; null where the model returned nothing usable. Exported for unit tests. */
export function alignTranslations(texts: string[], out: string[]): (string | null)[] {
  if (out.length !== texts.length) return texts.map(() => null);
  return out.map((t) => (t.trim() ? t.trim() : null));
}

/**
 * Returns a translation for every text (null if none could be made). Cached ones come from the
 * database, the rest go to the model in one call and are stored.
 */
export async function translateTexts(texts: string[], language: Language): Promise<(string | null)[]> {
  if (language === "de" || texts.length === 0) return texts.map(() => null);
  const admin = createAdminClient();
  const hashes = texts.map(hashText);
  const { data: cached } = await admin
    .from("text_translations")
    .select("source_hash, text")
    .eq("language", language)
    .in("source_hash", [...new Set(hashes)]);
  const byHash = new Map((cached ?? []).map((c) => [c.source_hash, c.text]));
  const missing = [...new Set(texts.filter((t, i) => !byHash.has(hashes[i])))];
  if (missing.length > 0) {
    const result = await generateStructured({
      system: systemPrompt(LANGUAGE_NAMES_EN[language]),
      user: buildUserPrompt(missing),
      jsonSchema,
      schema,
      timeoutMs: 30_000,
      thinking: "low",
    });
    const aligned = alignTranslations(missing, result.data.translations);
    const rows = missing.flatMap((t, i) =>
      aligned[i] ? [{ source_hash: hashText(t), language, text: aligned[i]!, model: result.model, prompt_version: PROMPT_VERSION }] : [],
    );
    if (rows.length) {
      const { error } = await admin.from("text_translations").upsert(rows, { onConflict: "source_hash,language" });
      if (error) console.error("translations not cached", error.message);
      for (const r of rows) byHash.set(r.source_hash, r.text);
    }
  }
  return hashes.map((h) => byHash.get(h) ?? null);
}
