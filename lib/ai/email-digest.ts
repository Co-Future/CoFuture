import { z } from "zod";
import { pseudonymize, restoreNames, type EmailMessage } from "@/lib/email/parse";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/email-digest";
import { stripSourceIds } from "./ids";
import { generateStructured } from "./llm";

// E-mail summary (roadmap "E-Mail-Zusammenfassung"). Only pseudonymized texts go to the model:
// people become "Person A …", addresses, phone numbers and IBANs are removed (lib/email/parse.ts).

const sourced = z.object({ text: z.string(), source_ids: z.array(z.string()) });
const digestSchema = z.object({
  summary: z.array(sourced),
  open_questions: z.array(sourced),
  deadlines: z.array(z.object({ text: z.string(), when: z.string(), source_ids: z.array(z.string()) })),
  reply_draft: z.string(),
});
type ModelDigest = z.infer<typeof digestSchema>;

const sourcedJson = {
  type: "object",
  additionalProperties: false,
  required: ["text", "source_ids"],
  properties: { text: { type: "string" }, source_ids: { type: "array", items: { type: "string" } } },
} as const;
const digestJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "open_questions", "deadlines", "reply_draft"],
  properties: {
    summary: { type: "array", items: sourcedJson },
    open_questions: { type: "array", items: sourcedJson },
    deadlines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "when", "source_ids"],
        properties: { text: { type: "string" }, when: { type: "string" }, source_ids: { type: "array", items: { type: "string" } } },
      },
    },
    reply_draft: { type: "string" },
  },
} as const;

export type SourcedPoint = { text: string; messageIds: string[] };
export type EmailDigest = {
  summary: SourcedPoint[];
  openQuestions: SourcedPoint[];
  deadlines: (SourcedPoint & { when: string })[];
  replyDraft: string;
  /** The messages as read, with the original sender names, for the source list. */
  messages: { id: string; from: string | null; date: string | null; excerpt: string }[];
  model: string;
  promptVersion: string;
};

/**
 * Belegbar: unknown message ids are dropped, points without a valid source are discarded.
 * Ids are removed from the texts, names are put back. Exported for unit tests.
 */
export function finalizeDigest(raw: ModelDigest, knownIds: string[], people: Record<string, string>) {
  const known = new Set(knownIds);
  const clean = (text: string) => restoreNames(stripSourceIds(text, "M"), people).trim();
  const points = (items: { text: string; source_ids: string[] }[], max: number) =>
    items
      .map((p) => ({ text: clean(p.text), messageIds: [...new Set(p.source_ids.map((id) => id.trim().toUpperCase()))].filter((id) => known.has(id)) }))
      .filter((p) => p.text.length > 0 && p.messageIds.length > 0)
      .slice(0, max);
  return {
    summary: points(raw.summary, 4),
    openQuestions: points(raw.open_questions, 8),
    deadlines: raw.deadlines
      .map((d) => ({ ...points([d], 1)[0], when: clean(d.when) }))
      .filter((d): d is SourcedPoint & { when: string } => Boolean(d.text) && d.when.length > 0)
      .slice(0, 8),
    replyDraft: restoreNames(stripSourceIds(raw.reply_draft, "M"), people).trim(),
  };
}

export async function digestEmail(messages: EmailMessage[], intent?: string): Promise<EmailDigest> {
  const { messages: pseudo, people } = pseudonymize(messages);
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt({ messages: pseudo, intent }),
    jsonSchema: digestJsonSchema,
    schema: digestSchema,
    // Someone waits on the page: Groq takes over if the free Gemini tier queues.
    timeoutMs: 15_000,
    thinking: "low",
  });
  return {
    ...finalizeDigest(result.data, pseudo.map((m) => m.id), people),
    messages: messages.map((m) => ({
      id: m.id,
      from: m.from,
      date: m.date,
      excerpt: m.body.length > 160 ? `${m.body.slice(0, 157)} …` : m.body,
    })),
    model: result.model,
    promptVersion: PROMPT_VERSION,
  };
}
