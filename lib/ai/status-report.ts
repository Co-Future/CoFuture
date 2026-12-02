import { z } from "zod";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/status-report";
import { stripSourceIds } from "./ids";
import { generateStructured } from "./llm";

// Status report of a Statusrunde: progress, blockers and tasks. Only pseudonyms (A01 …) and texts go to the model.

const sourced = z.object({ text: z.string(), source_ids: z.array(z.string()) });
const reportSchema = z.object({
  progress: z.array(sourced),
  blockers: z.array(sourced),
  tasks: z.array(z.object({ text: z.string(), owner: z.string(), due: z.string(), source_ids: z.array(z.string()) })),
});
type ModelReport = z.infer<typeof reportSchema>;

const sourcedJson = {
  type: "object",
  additionalProperties: false,
  required: ["text", "source_ids"],
  properties: { text: { type: "string" }, source_ids: { type: "array", items: { type: "string" } } },
} as const;
const reportJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["progress", "blockers", "tasks"],
  properties: {
    progress: { type: "array", items: sourcedJson },
    blockers: { type: "array", items: sourcedJson },
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "owner", "due", "source_ids"],
        properties: {
          text: { type: "string" },
          owner: { type: "string" },
          due: { type: "string" },
          source_ids: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

export type StatusPoint = { text: string; source_ids: string[] };
export type StatusTask = StatusPoint & { owner: string | null; due: string | null };
export type StatusReport = { progress: StatusPoint[]; blockers: StatusPoint[]; tasks: StatusTask[] };

/** Belegbar: unknown ids are dropped, points without a valid source are discarded. Exported for unit tests. */
export function finalizeStatusReport(raw: ModelReport, knownIds: string[]): StatusReport {
  const known = new Set(knownIds);
  const ids = (list: string[]) => [...new Set(list.map((id) => id.trim().toUpperCase()))].filter((id) => known.has(id));
  const clean = (text: string) => stripSourceIds(text, "A").trim();
  const points = (items: { text: string; source_ids: string[] }[], max: number) =>
    items
      .map((p) => ({ text: clean(p.text), source_ids: ids(p.source_ids) }))
      .filter((p) => p.text.length > 0 && p.source_ids.length > 0)
      .slice(0, max);
  return {
    progress: points(raw.progress, 6),
    blockers: points(raw.blockers, 8),
    tasks: raw.tasks
      .map((t) => {
        const owner = t.owner.trim().toUpperCase();
        return {
          text: clean(t.text),
          source_ids: ids(t.source_ids),
          owner: known.has(owner) ? owner : null,
          due: t.due.trim() ? clean(t.due) : null,
        };
      })
      .filter((t) => t.text.length > 0 && t.source_ids.length > 0)
      .slice(0, 12),
  };
}

export async function buildStatusReport(input: { questions: { body: string; answers: { id: string; text: string }[] }[] }) {
  const knownIds = [...new Set(input.questions.flatMap((q) => q.answers.map((a) => a.id)))];
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt(input),
    jsonSchema: reportJsonSchema,
    schema: reportSchema,
    timeoutMs: 60_000,
    thinking: "low",
  });
  return { report: finalizeStatusReport(result.data, knownIds), model: result.model, promptVersion: PROMPT_VERSION };
}
