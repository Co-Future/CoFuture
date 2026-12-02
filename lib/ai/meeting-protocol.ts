import { z } from "zod";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/meeting-protocol";
import type { Segment } from "@/lib/stt/meeting";
import { generateStructured } from "./llm";

const point = z.object({ text: z.string(), segment_ids: z.array(z.string()) });
const schema = z.object({
  summary: z.array(point),
  decisions: z.array(point),
  tasks: z.array(z.object({ text: z.string(), owner: z.string(), due: z.string(), segment_ids: z.array(z.string()) })),
  open_questions: z.array(point),
});
type Raw = z.infer<typeof schema>;
const pointJson = {
  type: "object",
  additionalProperties: false,
  required: ["text", "segment_ids"],
  properties: { text: { type: "string" }, segment_ids: { type: "array", items: { type: "string" } } },
} as const;
const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "decisions", "tasks", "open_questions"],
  properties: {
    summary: { type: "array", items: pointJson },
    decisions: { type: "array", items: pointJson },
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "owner", "due", "segment_ids"],
        properties: { text: { type: "string" }, owner: { type: "string" }, due: { type: "string" }, segment_ids: { type: "array", items: { type: "string" } } },
      },
    },
    open_questions: { type: "array", items: pointJson },
  },
} as const;

export type ProtocolPoint = { text: string; segment_ids: string[] };
export type Protocol = {
  summary: ProtocolPoint[];
  decisions: ProtocolPoint[];
  tasks: (ProtocolPoint & { owner: string | null; due: string | null })[];
  open_questions: ProtocolPoint[];
};

export const MAX_TRANSCRIPT_CHARS = 120_000;

/** "s 4", "S04" and "4" all mean S4. */
function normalizeId(id: string) {
  const compact = id.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const n = /^S?0*(\d+)$/.exec(compact);
  return n ? `S${n[1]}` : compact;
}

/** Belegbar: only points with at least one known passage; ids removed from texts. Exported for unit tests. */
export function finalizeProtocol(raw: Raw, segmentIds: string[]): Protocol {
  const known = new Set(segmentIds);
  const clean = (t: string) => t.replace(/\s*\((?:S\d+(?:\s*[,/und]+\s*)?)+\)/g, "").replace(/\bS\d+\b/g, "").replace(/[ \t]{2,}/g, " ").trim();
  const ids = (list: string[]) => [...new Set(list.map(normalizeId))].filter((id) => known.has(id));
  const points = (items: { text: string; segment_ids: string[] }[], max: number) =>
    items.map((p) => ({ text: clean(p.text), segment_ids: ids(p.segment_ids) })).filter((p) => p.text && p.segment_ids.length > 0).slice(0, max);
  return {
    summary: points(raw.summary, 8),
    decisions: points(raw.decisions, 12),
    tasks: raw.tasks
      .map((t) => ({ text: clean(t.text), segment_ids: ids(t.segment_ids), owner: t.owner.trim() || null, due: t.due.trim() || null }))
      .filter((t) => t.text && t.segment_ids.length > 0)
      .slice(0, 20),
    open_questions: points(raw.open_questions, 10),
  };
}

/** Only the transcript and the agenda go to the model; long transcripts are cut at MAX_TRANSCRIPT_CHARS. */
export async function buildProtocol(input: { title: string; agenda: string[]; segments: Segment[] }) {
  let total = 0;
  const segments = input.segments.filter((s) => (total += s.text.length) <= MAX_TRANSCRIPT_CHARS);
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt({ ...input, segments }),
    jsonSchema,
    schema,
    timeoutMs: 90_000,
    thinking: "low",
  });
  return { protocol: finalizeProtocol(result.data, segments.map((s) => s.id)), model: result.model, promptVersion: PROMPT_VERSION };
}
