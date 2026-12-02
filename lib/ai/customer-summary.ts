import { z } from "zod";
import { pseudonymize, restoreNames } from "@/lib/email/parse";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/customer-summary";
import { stripSourceIds } from "./ids";
import { generateStructured } from "./llm";

// Summary of a customer history. Contact names become "Person A …", addresses and phone numbers are
// removed before the model sees anything (same helper as the e-mail summary).

const sourced = z.object({ text: z.string(), source_ids: z.array(z.string()) });
const summarySchema = z.object({ points: z.array(sourced), open_items: z.array(sourced) });
type ModelSummary = z.infer<typeof summarySchema>;
const sourcedJson = {
  type: "object",
  additionalProperties: false,
  required: ["text", "source_ids"],
  properties: { text: { type: "string" }, source_ids: { type: "array", items: { type: "string" } } },
} as const;
const summaryJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["points", "open_items"],
  properties: { points: { type: "array", items: sourcedJson }, open_items: { type: "array", items: sourcedJson } },
} as const;

export type CustomerPoint = { text: string; event_ids: string[] };
export const MAX_SUMMARY_EVENTS = 40;

/** "e 3", "E-3" and "3" all mean E3; models write ids in different ways. */
function normalizeId(id: string): string {
  const compact = id.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^\d+$/.test(compact) ? `E${compact}` : compact;
}

/** Belegbar: model ids (E1 …) map back to event ids; points without a valid source are dropped. Exported for tests. */
export function finalizeCustomerSummary(raw: ModelSummary, idMap: Record<string, string>, people: Record<string, string>) {
  const clean = (text: string) => restoreNames(stripSourceIds(text, "E"), people).trim();
  const points = (items: { text: string; source_ids: string[] }[], max: number): CustomerPoint[] =>
    items
      .map((p) => ({
        text: clean(p.text),
        event_ids: [...new Set(p.source_ids.map((id) => idMap[normalizeId(id)]).filter(Boolean))],
      }))
      .filter((p) => p.text.length > 0 && p.event_ids.length > 0)
      .slice(0, max);
  return { points: points(raw.points, 5), open_items: points(raw.open_items, 8) };
}

export async function summarizeCustomer(input: {
  customer: string;
  contact: string | null;
  events: { id: string; kind: string; created_at: string; title: string; body: string }[];
}) {
  const events = input.events.slice(0, MAX_SUMMARY_EVENTS);
  const idMap: Record<string, string> = {};
  const messages = events.map((e, i) => {
    idMap[`E${i + 1}`] = e.id;
    return { id: `E${i + 1}`, from: null, to: [] as string[], date: e.created_at.slice(0, 10), body: `${e.title}\n${e.body}`.trim() };
  });
  // The contact person is registered as a recipient, so their name is replaced in every entry.
  if (messages[0] && input.contact) messages[0].to = [input.contact];
  const { messages: clean, people } = pseudonymize(messages);
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt({
      customer: input.customer,
      events: clean.map((m, i) => ({ id: m.id, kind: events[i].kind, date: m.date ?? "", body: m.body })),
    }),
    jsonSchema: summaryJsonSchema,
    schema: summarySchema,
    timeoutMs: 30_000,
    thinking: "low",
  });
  return { ...finalizeCustomerSummary(result.data, idMap, people), model: result.model, promptVersion: PROMPT_VERSION, eventCount: events.length };
}
