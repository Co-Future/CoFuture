import { z } from "zod";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/chat-findings";
import { generateStructured } from "./llm";

// Anbindung an Slack (ADR 015): decisions, tasks, questions and problems from new chat messages.
// Only pseudonyms and texts go to the model.

const KINDS = ["decision", "task", "question", "problem"] as const;
export type ChatFindingKind = (typeof KINDS)[number];

const schema = z.object({
  items: z.array(
    z.object({
      kind: z.string(),
      text: z.string(),
      owner: z.string().optional().default(""),
      due: z.string().optional().default(""),
      quote: z.string().optional().default(""),
      message_ids: z.array(z.string()),
    }),
  ),
});
type Raw = z.infer<typeof schema>;

const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "text", "owner", "due", "quote", "message_ids"],
        properties: {
          kind: { type: "string", enum: [...KINDS] },
          text: { type: "string" },
          owner: { type: "string" },
          due: { type: "string" },
          quote: { type: "string" },
          message_ids: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

export type ChatMessageInput = { id: string; author: string; text: string };
export type ChatFinding = {
  kind: ChatFindingKind;
  text: string;
  owner: string | null;
  due: string | null;
  literal: boolean;
  messageIds: string[];
};

export const MAX_MESSAGES = 80;

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/[„“"'»«]/g, "").trim();

/** "n 3", "N03" and "3" all mean N3. */
function normalizeId(id: string) {
  const compact = id.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const n = /^N?0*(\d+)$/.exec(compact);
  return n ? `N${n[1]}` : compact;
}

/**
 * Belegbar: only points with at least one known message. "literal" only if the quote really appears in one
 * of its messages, otherwise the point counts as derived. Owners must be one of the pseudonyms.
 * Exported for unit tests.
 */
export function finalizeChatFindings(raw: Raw, messages: ChatMessageInput[]): ChatFinding[] {
  const byId = new Map(messages.map((m) => [m.id, m]));
  const authors = new Set(messages.map((m) => m.author));
  const clean = (t: string) => t.replace(/\s*\((?:N\d+(?:\s*[,/und]+\s*)?)+\)/g, "").replace(/\bN\d+\b/g, "").replace(/[ \t]{2,}/g, " ").trim();
  const seen = new Set<string>();
  const out: ChatFinding[] = [];
  for (const item of raw.items) {
    if (!(KINDS as readonly string[]).includes(item.kind)) continue;
    const ids = [...new Set(item.message_ids.map(normalizeId))].filter((id) => byId.has(id));
    const text = clean(item.text).slice(0, 500);
    if (ids.length === 0 || !text) continue;
    const key = `${item.kind}:${normalize(text)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const quote = normalize(item.quote ?? "");
    const literal = quote.length >= 8 && ids.some((id) => normalize(byId.get(id)!.text).includes(quote));
    const owner = item.kind === "task" && authors.has((item.owner ?? "").trim()) ? item.owner!.trim() : null;
    const due = item.kind === "task" && item.due?.trim() ? item.due.trim().slice(0, 60) : null;
    out.push({ kind: item.kind as ChatFindingKind, text, owner, due, literal, messageIds: ids });
  }
  return out.slice(0, 30);
}

export async function extractChatFindings(input: { channel: string; messages: ChatMessageInput[] }) {
  const messages = input.messages.slice(-MAX_MESSAGES);
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt({ channel: input.channel, messages }),
    jsonSchema,
    schema,
    timeoutMs: 45_000,
    thinking: "low",
  });
  return { findings: finalizeChatFindings(result.data, messages), model: result.model, promptVersion: PROMPT_VERSION };
}
