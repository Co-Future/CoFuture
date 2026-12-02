import { z } from "zod";
import { pseudonymize, restoreNames } from "@/lib/email/parse";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/web-request";
import { generateStructured } from "./llm";

// Category, urgency and a short summary for a request from the website form. The sender's name
// becomes "Person A", e-mail addresses and phone numbers are removed before the model sees the text.

const triageSchema = z.object({ category: z.string(), urgency: z.enum(["low", "normal", "high"]), summary: z.string() });
const triageJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["category", "urgency", "summary"],
  properties: {
    category: { type: "string" },
    urgency: { type: "string", enum: ["low", "normal", "high"] },
    summary: { type: "string" },
  },
} as const;

export type Triage = { category: string | null; urgency: "low" | "normal" | "high"; summary: string | null };

/** Only allowed categories; summary trimmed and with the name put back. Exported for unit tests. */
export function finalizeTriage(raw: z.infer<typeof triageSchema>, categories: string[], people: Record<string, string>): Triage {
  const category = categories.find((c) => c.toLowerCase() === raw.category.trim().toLowerCase()) ?? null;
  const summary = restoreNames(raw.summary.trim(), people).slice(0, 1000);
  return { category, urgency: raw.urgency, summary: summary || null };
}

export async function triageWebRequest(input: { name: string; message: string; categories: string[] }) {
  const { messages, people } = pseudonymize([{ id: "M1", from: null, to: [input.name], date: null, body: input.message }]);
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt({ categories: input.categories, message: messages[0].body }),
    jsonSchema: triageJsonSchema,
    schema: triageSchema,
    timeoutMs: 20_000,
    thinking: "low",
  });
  return { ...finalizeTriage(result.data, input.categories, people), model: result.model, promptVersion: PROMPT_VERSION };
}
