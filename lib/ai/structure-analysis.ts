import * as extract from "@/prompts/v3/structures-extract";
import * as synthesis from "@/prompts/v3/structures-synthesis";
import { generateStructured, LlmError } from "./llm";
import {
  extractionJsonSchema,
  extractionOnly,
  extractionSchema,
  finalizeExtraction,
  finalizeSynthesis,
  synthesisJsonSchema,
  synthesisSchema,
  type StructureResult,
} from "./structures";

export type StructureInput = { question: string; context?: string | null; responses: { id: string; text: string }[] };

export type StructureRun = StructureResult & {
  promptVersion: string;
  provider: string;
  model: string;
  ms: number;
  /** Items that passed the checks after step 1, before merging. */
  extracted: number;
  synthesized: boolean;
  /** Pseudonyms and model output only, for tracing an odd result. */
  raw: { extract: unknown; synthesis: unknown };
  failures: string[];
};

/** Off unless ANALYSIS_STRUCTURES=on, so staging and production can be switched separately. */
export function structuresEnabled(): boolean {
  return process.env.ANALYSIS_STRUCTURES === "on";
}

/**
 * Step 1 extracts, the code checks; step 2 merges, the code checks again (lib/ai/structures.ts).
 * Only pseudonyms, the question, the context and answer texts go to the model.
 * If step 2 fails, the checked result of step 1 is kept: a weaker result beats none.
 */
export async function buildStructures(input: StructureInput): Promise<StructureRun> {
  const first = await generateStructured({
    system: extract.SYSTEM_PROMPT,
    user: extract.buildUserPrompt(input),
    jsonSchema: extractionJsonSchema,
    schema: extractionSchema,
    timeoutMs: 45_000,
  });
  const items = finalizeExtraction(first.data, input.responses);
  const base = {
    promptVersion: extract.PROMPT_VERSION,
    provider: first.provider,
    model: first.model,
    extracted: items.length,
  };

  if (items.length < 2) {
    return {
      ...base,
      ...extractionOnly(items),
      ms: first.ms,
      synthesized: false,
      raw: { extract: first.raw, synthesis: null },
      failures: first.failures,
    };
  }

  try {
    const second = await generateStructured({
      system: synthesis.SYSTEM_PROMPT,
      user: synthesis.buildUserPrompt({ question: input.question, items }),
      jsonSchema: synthesisJsonSchema,
      schema: synthesisSchema,
      timeoutMs: 45_000,
    });
    return {
      ...base,
      ...finalizeSynthesis(second.data, items),
      ms: first.ms + second.ms,
      synthesized: true,
      raw: { extract: first.raw, synthesis: second.raw },
      failures: [...first.failures, ...second.failures],
    };
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    return {
      ...base,
      ...extractionOnly(items),
      ms: first.ms,
      synthesized: false,
      raw: { extract: first.raw, synthesis: null },
      failures: [...first.failures, `synthesis: ${String(error).slice(0, 300)}`],
    };
  }
}
