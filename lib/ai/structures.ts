import { z } from "zod";
import { idResolver } from "./perspective-map";

/**
 * Structure analysis (ADR 014): processes, use cases, problems and requirements found in the answers to
 * one question. Runs next to the perspective map and never changes it.
 *
 * Two model calls (extract, synthesise), each followed by checks in code. The code, not the model, decides:
 * - which sources count (unknown ids are dropped, statements without a source are discarded),
 * - whether a field is "literal" (its quote really stands in a source) or "derived" (the model's reading),
 * - how often something was mentioned (counted from the sources),
 * - that nothing the extraction found gets lost in the synthesis, single voices included.
 */

export const STRUCTURE_KINDS = ["process", "use_case", "problem", "requirement"] as const;
export type StructureKind = (typeof STRUCTURE_KINDS)[number];

export const FIELD_KEYS = ["trigger", "step", "role", "pain_point", "actor", "goal", "benefit", "impact", "reason"] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const SEVERITIES = ["low", "medium", "high"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Upper bounds, so a runaway model answer cannot flood the page or the knowledge store. */
const MAX_ITEMS = 40;
const MAX_FIELDS = 24;
/** Quotes shorter than this prove nothing ("ja", "gut") and are not accepted as literal evidence. */
const MIN_QUOTE_CHARS = 8;

// ------------------------------------------------------------------------------------------ extract

const modelField = z.object({
  key: z.enum(FIELD_KEYS),
  value: z.string(),
  /** Exact words from the answer that carry this field; empty when the field is the model's reading. */
  quote: z.string(),
  source_ids: z.array(z.string()),
});

export const extractionSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(STRUCTURE_KINDS),
      title: z.string(),
      summary: z.string(),
      source_ids: z.array(z.string()),
      fields: z.array(modelField),
    }),
  ),
});
export type ModelExtraction = z.infer<typeof extractionSchema>;

const stringArray = { type: "array", items: { type: "string" } } as const;
const fieldJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["key", "value", "quote", "source_ids"],
  properties: {
    key: { type: "string", enum: [...FIELD_KEYS] },
    value: { type: "string" },
    quote: { type: "string" },
    source_ids: stringArray,
  },
} as const;

export const extractionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "summary", "source_ids", "fields"],
        properties: {
          kind: { type: "string", enum: [...STRUCTURE_KINDS] },
          title: { type: "string" },
          summary: { type: "string" },
          source_ids: stringArray,
          fields: { type: "array", items: fieldJsonSchema },
        },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------------------- synthesis

export const synthesisSchema = z.object({
  /** Named first, assigned afterwards: makes the grouping more stable across runs. */
  themes: z.array(z.string()),
  structures: z.array(
    z.object({
      kind: z.enum(STRUCTURE_KINDS),
      title: z.string(),
      summary: z.string(),
      theme: z.string(),
      /** Ids of the extracted items (S1, S2 …) this structure brings together. */
      part_ids: z.array(z.string()),
      fields: z.array(z.object({ key: z.enum(FIELD_KEYS), value: z.string(), part_ids: z.array(z.string()) })),
      variants: z.array(z.object({ text: z.string(), part_ids: z.array(z.string()) })),
      severity: z.enum(SEVERITIES),
      /** "Als … möchte ich …, damit …" for use cases and requirements; empty otherwise. */
      user_story: z.string(),
    }),
  ),
  summary: z.object({ text: z.string(), part_ids: z.array(z.string()) }),
});
export type ModelSynthesis = z.infer<typeof synthesisSchema>;

export const synthesisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["themes", "structures", "summary"],
  properties: {
    themes: stringArray,
    structures: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "summary", "theme", "part_ids", "fields", "variants", "severity", "user_story"],
        properties: {
          kind: { type: "string", enum: [...STRUCTURE_KINDS] },
          title: { type: "string" },
          summary: { type: "string" },
          theme: { type: "string" },
          part_ids: stringArray,
          fields: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["key", "value", "part_ids"],
              properties: { key: { type: "string", enum: [...FIELD_KEYS] }, value: { type: "string" }, part_ids: stringArray },
            },
          },
          variants: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "part_ids"],
              properties: { text: { type: "string" }, part_ids: stringArray },
            },
          },
          severity: { type: "string", enum: [...SEVERITIES] },
          user_story: { type: "string" },
        },
      },
    },
    summary: {
      type: "object",
      additionalProperties: false,
      required: ["text", "part_ids"],
      properties: { text: { type: "string" }, part_ids: stringArray },
    },
  },
} as const;

// -------------------------------------------------------------------------------------- stored shape

export type StructureField = {
  key: FieldKey;
  value: string;
  /** "literal": the quote stands in one of the sources. "derived": AsyncMeet's reading, shown as such. */
  basis: "literal" | "derived";
  quote: string | null;
  source_ids: string[];
};

export type Structure = {
  kind: StructureKind;
  title: string;
  summary: string;
  theme: string | null;
  source_ids: string[];
  fields: StructureField[];
  variants: { text: string; source_ids: string[] }[];
  /** A process without trigger or with fewer than two steps: shown as incomplete, never filled in. */
  incomplete: boolean;
  /** AsyncMeet's estimate, labelled as such. Null when no synthesis ran. */
  severity: Severity | null;
  user_story: string | null;
  /** Distinct answers behind this structure, counted by the code. */
  mentions: number;
};

export type StructureResult = {
  structures: Structure[];
  overview: { text: string; source_ids: string[] } | null;
};

// --------------------------------------------------------------------------------------- the checks

/** Lower case, one kind of quote and dash, single spaces, no punctuation at the edges. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[„“”«»"‚‘’'`´]/g, '"')
    .replace(/[‐‑‒–—―]/g, "-")
    // The prompt shows < and > as ‹ › (delimiter safety); a quote copied from there must still match.
    .replace(/‹/g, "<")
    .replace(/›/g, ">")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s"'.,;:!?…-]+|[\s"'.,;:!?…-]+$/g, "");
}

/** The source ids (resolved) whose text contains the quote, word for word after normalising. */
export function quoteSources(quote: string, sourceIds: string[], texts: Map<string, string>): string[] {
  const q = normalizeText(quote);
  if (q.length < MIN_QUOTE_CHARS) return [];
  return sourceIds.filter((id) => normalizeText(texts.get(id) ?? "").includes(q));
}

const unique = (ids: string[]) => [...new Set(ids)];
const clean = (text: string) => text.trim().replace(/\s+/g, " ");

function isIncomplete(kind: StructureKind, fields: { key: FieldKey }[]): boolean {
  if (kind !== "process") return false;
  return !fields.some((f) => f.key === "trigger") || fields.filter((f) => f.key === "step").length < 2;
}

export type ExtractedItem = Structure & { id: string };

/**
 * Checks the extraction against the answers. Returns the items that survive, numbered S1, S2 … for the
 * synthesis. Everything the model claims is checked against `responses`; nothing is taken on trust.
 */
export function finalizeExtraction(raw: ModelExtraction, responses: { id: string; text: string }[]): ExtractedItem[] {
  const known = responses.map((r) => r.id);
  const resolve = idResolver(known);
  const texts = new Map(responses.map((r) => [r.id, r.text]));
  const ids = (list: string[]) => unique(list.map(resolve).filter((id): id is string => id !== null));

  const items: ExtractedItem[] = [];
  for (const item of raw.items.slice(0, MAX_ITEMS)) {
    const title = clean(item.title);
    const itemSources = ids(item.source_ids);
    if (!title || itemSources.length === 0) continue;

    const fields: StructureField[] = [];
    for (const field of item.fields.slice(0, MAX_FIELDS)) {
      const value = clean(field.value);
      // A field cites sources of its own item. Without its own ids it inherits the item's sources;
      // with ids that all point elsewhere (unknown or another item's) it is discarded.
      const sources = field.source_ids.length === 0 ? itemSources : ids(field.source_ids).filter((id) => itemSources.includes(id));
      if (!value || sources.length === 0) continue;
      const proven = field.quote.trim() ? quoteSources(field.quote, sources, texts) : [];
      fields.push({
        key: field.key,
        value,
        basis: proven.length > 0 ? "literal" : "derived",
        quote: proven.length > 0 ? clean(field.quote) : null,
        source_ids: proven.length > 0 ? proven : sources,
      });
    }

    items.push({
      id: `S${items.length + 1}`,
      kind: item.kind,
      title,
      summary: clean(item.summary),
      theme: null,
      source_ids: itemSources,
      fields,
      variants: [],
      incomplete: isIncomplete(item.kind, fields),
      severity: null,
      user_story: null,
      mentions: itemSources.length,
    });
  }
  return items;
}

/**
 * Checks the synthesis against the extracted items:
 * - sources of a structure are the union of its parts' sources (the model never names answers here),
 * - unknown part ids are dropped, structures without parts are discarded,
 * - a field is literal only when it repeats a literal field of one of its parts word for word,
 * - every extracted item ends up somewhere: items the synthesis left out are kept as they are
 *   (this keeps single voices visible),
 * - mentions are counted by the code, sorted by mentions, then severity.
 */
export function finalizeSynthesis(raw: ModelSynthesis, items: ExtractedItem[]): StructureResult {
  const byId = new Map(items.map((i) => [i.id, i]));
  const partIds = (list: string[]) => unique(list.map((p) => p.trim().toUpperCase()).filter((p) => byId.has(p)));
  const sourcesOf = (parts: string[]) => unique(parts.flatMap((p) => byId.get(p)!.source_ids)).sort();
  const covered = new Set<string>();
  const structures: Structure[] = [];

  for (const s of raw.structures.slice(0, MAX_ITEMS)) {
    const parts = partIds(s.part_ids);
    const title = clean(s.title);
    if (parts.length === 0 || !title) continue;
    parts.forEach((p) => covered.add(p));
    const partFields = parts.flatMap((p) => byId.get(p)!.fields);

    const fields: StructureField[] = [];
    for (const f of s.fields.slice(0, MAX_FIELDS)) {
      const value = clean(f.value);
      const fieldParts = partIds(f.part_ids).filter((p) => parts.includes(p));
      if (!value || fieldParts.length === 0) continue;
      const same = partFields.find(
        (pf) => pf.basis === "literal" && pf.key === f.key && normalizeText(pf.value) === normalizeText(value),
      );
      fields.push(
        same
          ? { ...same, value }
          : { key: f.key, value, basis: "derived", quote: null, source_ids: sourcesOf(fieldParts) },
      );
    }

    const sourceIds = sourcesOf(parts);
    structures.push({
      kind: s.kind,
      title,
      summary: clean(s.summary),
      theme: clean(s.theme) || null,
      source_ids: sourceIds,
      fields,
      variants: s.variants
        .map((v) => ({ text: clean(v.text), source_ids: sourcesOf(partIds(v.part_ids).filter((p) => parts.includes(p))) }))
        .filter((v) => v.text && v.source_ids.length > 0),
      incomplete: isIncomplete(s.kind, fields),
      severity: s.severity,
      user_story: (s.kind === "use_case" || s.kind === "requirement") && clean(s.user_story) ? clean(s.user_story) : null,
      mentions: sourceIds.length,
    });
  }

  // Nothing is lost: what the synthesis left out stays visible as the extraction found it.
  for (const item of items) {
    if (!covered.has(item.id)) structures.push(withoutId(item));
  }

  const overviewParts = partIds(raw.summary.part_ids);
  const overviewText = clean(raw.summary.text);
  const overview = overviewText && overviewParts.length > 0 ? { text: overviewText, source_ids: sourcesOf(overviewParts) } : null;
  return { structures: sortStructures(structures), overview };
}

/** Without a synthesis (it failed or there was nothing to merge), the checked extraction is the result. */
export function extractionOnly(items: ExtractedItem[]): StructureResult {
  return { structures: sortStructures(items.map(withoutId)), overview: null };
}

function withoutId(item: ExtractedItem): Structure {
  const { id: _id, ...rest } = item;
  void _id;
  return rest;
}

const severityRank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const kindRank: Record<StructureKind, number> = { process: 0, problem: 1, use_case: 2, requirement: 3 };

function sortStructures(list: Structure[]): Structure[] {
  return [...list].sort(
    (a, b) =>
      kindRank[a.kind] - kindRank[b.kind] ||
      b.mentions - a.mentions ||
      (a.severity ? severityRank[a.severity] : 3) - (b.severity ? severityRank[b.severity] : 3),
  );
}
