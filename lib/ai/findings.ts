import { z } from "zod";
import { buildUserPrompt, PROMPT_VERSION, SYSTEM_PROMPT } from "@/prompts/v1/findings";
import { stripSourceIds } from "./ids";
import { generateStructured } from "./llm";
import { idResolver, type MapInput } from "./perspective-map";

// Processes, use cases, problems and requirements from the answers to one question.
// Code checks what the model claims: a "literal" finding needs its quote in a source answer,
// otherwise it becomes "derived"; a process needs a trigger and two steps.

export const FINDING_KINDS = ["process", "use_case", "problem", "requirement"] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

const findingSchema = z.object({
  kind: z.enum(FINDING_KINDS),
  title: z.string(),
  basis: z.enum(["literal", "derived"]),
  quote: z.string(),
  severity: z.enum(["low", "medium", "high"]),
  source_ids: z.array(z.string()),
  trigger: z.string(),
  steps: z.array(z.string()),
  actors: z.array(z.string()),
  pain_point: z.string(),
  actor: z.string(),
  goal: z.string(),
  benefit: z.string(),
  description: z.string(),
});
const modelSchema = z.object({ findings: z.array(findingSchema) });
type ModelFinding = z.infer<typeof findingSchema>;

const str = { type: "string" } as const;
const strs = { type: "array", items: str } as const;
const modelJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["findings"],
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "basis", "quote", "severity", "source_ids", "trigger", "steps", "actors", "pain_point", "actor", "goal", "benefit", "description"],
        properties: {
          kind: { type: "string", enum: [...FINDING_KINDS] },
          title: str,
          basis: { type: "string", enum: ["literal", "derived"] },
          quote: str,
          severity: { type: "string", enum: ["low", "medium", "high"] },
          source_ids: strs,
          trigger: str,
          steps: strs,
          actors: strs,
          pain_point: str,
          actor: str,
          goal: str,
          benefit: str,
          description: str,
        },
      },
    },
  },
} as const;

export type Finding = {
  kind: FindingKind;
  title: string;
  basis: "literal" | "derived";
  quote: string | null;
  severity: "low" | "medium" | "high";
  source_ids: string[];
  details: Record<string, string | string[]>;
};

const normalize = (text: string) => text.toLowerCase().replace(/[„“"'»«]/g, "").replace(/\s+/g, " ").trim();
const clean = (text: string) => stripSourceIds(text, "A").trim();

/**
 * Belegbar und ehrlich:
 * - unknown source ids are dropped, findings without a source are discarded;
 * - "literal" only if the quote is found in one of its source answers, otherwise "derived" without quote;
 * - a process needs a trigger and at least two steps, a use case an actor and a goal, the others a description;
 * - sorted by severity, then by how many answers support it.
 * Exported for unit tests.
 */
export function finalizeFindings(raw: ModelFinding[], responses: MapInput["responses"]): Finding[] {
  const resolve = idResolver(responses.map((r) => r.id));
  const textById = new Map(responses.map((r) => [r.id, normalize(r.text)]));
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return raw
    .map((f): Finding | null => {
      const source_ids = [...new Set(f.source_ids.map(resolve).filter((id): id is string => id !== null))];
      const title = clean(f.title);
      if (source_ids.length === 0 || !title) return null;
      const quote = f.quote.trim();
      const literal = f.basis === "literal" && quote.length >= 3 && source_ids.some((id) => textById.get(id)?.includes(normalize(quote)));
      let details: Finding["details"];
      if (f.kind === "process") {
        const steps = f.steps.map(clean).filter(Boolean);
        if (!f.trigger.trim() || steps.length < 2) return null;
        details = { trigger: clean(f.trigger), steps, actors: f.actors.map(clean).filter(Boolean), pain_point: clean(f.pain_point) };
      } else if (f.kind === "use_case") {
        if (!f.actor.trim() || !f.goal.trim()) return null;
        details = { actor: clean(f.actor), goal: clean(f.goal), benefit: clean(f.benefit) };
      } else {
        if (!f.description.trim()) return null;
        details = { description: clean(f.description) };
      }
      return { kind: f.kind, title, basis: literal ? "literal" : "derived", quote: literal ? quote : null, severity: f.severity, source_ids, details };
    })
    .filter((f): f is Finding => f !== null)
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.source_ids.length - a.source_ids.length)
    .slice(0, 20);
}

export async function extractFindings(input: MapInput) {
  const result = await generateStructured({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt(input),
    jsonSchema: modelJsonSchema,
    schema: modelSchema,
    timeoutMs: 60_000,
    thinking: "low",
  });
  return { findings: finalizeFindings(result.data.findings, input.responses), model: result.model, promptVersion: PROMPT_VERSION };
}
