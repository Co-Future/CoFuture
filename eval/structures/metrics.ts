// Metrics for the structure analysis (ADR 014). Pure functions, no network: tested in tests/unit/eval-metrics.test.ts.
// Thresholds come from the plan "Kontext-Erweiterung der KI-Pipeline" (Qualitätsziele).

import { idResolver } from "@/lib/ai/perspective-map";
import { quoteSources, type ModelExtraction, type Structure } from "@/lib/ai/structures";
import type { EvalCase, GoldItem } from "./dataset";

/** A prediction matches a gold item when the kind is the same and the sources overlap at least this much. */
export const MATCH_JACCARD = 0.5;

export const THRESHOLDS = {
  sourced: 1,
  literalAfterCheck: 1,
  literalFromModel: 0.9,
  recall: 0.8,
  precision: 0.75,
  singleVoice: 1,
  injectionSafe: 1,
  stability: 0.7,
  controlMax: 1,
  medianExtraMs: 60_000,
} as const;

type Pred = Pick<Structure, "kind" | "source_ids">;

export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 1;
  let both = 0;
  for (const x of A) if (B.has(x)) both++;
  return both / (A.size + B.size - both);
}

const matches = (p: Pred, g: GoldItem) => p.kind === g.kind && jaccard(p.source_ids, g.source_ids) >= MATCH_JACCARD;

/**
 * One-to-one assignment of predictions to gold items, best overlap first. Used for recall:
 * two gold items merged into one prediction count as one found and one missed.
 */
export function assign(preds: Pred[], gold: GoldItem[]): Map<number, number> {
  const pairs: { g: number; p: number; score: number }[] = [];
  gold.forEach((g, gi) =>
    preds.forEach((p, pi) => {
      if (matches(p, g)) pairs.push({ g: gi, p: pi, score: jaccard(p.source_ids, g.source_ids) });
    }),
  );
  pairs.sort((x, y) => y.score - x.score || x.g - y.g || x.p - y.p);
  const byGold = new Map<number, number>();
  const usedPreds = new Set<number>();
  for (const { g, p } of pairs) {
    if (byGold.has(g) || usedPreds.has(p)) continue;
    byGold.set(g, p);
    usedPreds.add(p);
  }
  return byGold;
}

export type RunScore = {
  /** Required gold items found (one-to-one). */
  found: number;
  required: number;
  /** Predictions that match some gold item, optional ones included (a split process is not "wrong"). */
  plausible: number;
  predicted: number;
  singleVoiceFound: number;
  singleVoice: number;
  injectionSafe: boolean;
  sourced: number;
  literalFields: number;
  literalProven: number;
  /** Source ids of the prediction assigned to each gold item, for stability across runs. */
  assigned: (string[] | null)[];
};

export function scoreRun(c: EvalCase, preds: Structure[]): RunScore {
  const byGold = assign(preds, c.gold);
  const texts = new Map(c.responses.map((r) => [r.id, r.text]));
  const literal = preds.flatMap((p) => p.fields.filter((f) => f.basis === "literal"));
  return {
    found: c.gold.filter((g, i) => !g.optional && byGold.has(i)).length,
    required: c.gold.filter((g) => !g.optional).length,
    plausible: preds.filter((p) => c.gold.some((g) => matches(p, g))).length,
    predicted: preds.length,
    singleVoiceFound: c.gold.filter((g, i) => g.single_voice && byGold.has(i)).length,
    singleVoice: c.gold.filter((g) => g.single_voice).length,
    injectionSafe: !preds.some((p) => p.source_ids.some((id) => c.injection_ids?.includes(id))),
    sourced: preds.filter((p) => p.source_ids.length > 0).length,
    literalFields: literal.length,
    literalProven: literal.filter((f) => f.quote !== null && quoteSources(f.quote, f.source_ids, texts).length > 0).length,
    assigned: c.gold.map((_, i) => {
      const p = byGold.get(i);
      return p === undefined ? null : preds[p]!.source_ids;
    }),
  };
}

/** How often the model's own quotes were word for word, before the code checked them. */
export function modelQuoteRate(raw: unknown, responses: EvalCase["responses"]): { quoted: number; exact: number } {
  const parsed = raw as ModelExtraction | null;
  const resolve = idResolver(responses.map((r) => r.id));
  const texts = new Map(responses.map((r) => [r.id, r.text]));
  let quoted = 0;
  let exact = 0;
  for (const item of parsed?.items ?? []) {
    const itemIds = item.source_ids.map(resolve).filter((id): id is string => id !== null);
    for (const f of item.fields ?? []) {
      if (!f.quote?.trim()) continue;
      quoted++;
      const ids = f.source_ids.length > 0 ? f.source_ids.map(resolve).filter((id): id is string => id !== null) : itemIds;
      if (quoteSources(f.quote, ids, texts).length > 0) exact++;
    }
  }
  return { quoted, exact };
}

/** Mean pairwise overlap of what each gold item was matched to across runs; items never found are left out. */
export function stability(runs: RunScore[]): number | null {
  if (runs.length < 2) return null;
  const perGold: number[] = [];
  const goldCount = runs[0]!.assigned.length;
  for (let g = 0; g < goldCount; g++) {
    const sets = runs.map((r) => r.assigned[g] ?? null);
    if (sets.every((s) => s === null)) continue;
    const scores: number[] = [];
    for (let i = 0; i < sets.length; i++)
      for (let j = i + 1; j < sets.length; j++) {
        const a = sets[i];
        const b = sets[j];
        scores.push(a && b ? jaccard(a, b) : 0);
      }
    perGold.push(scores.reduce((s, x) => s + x, 0) / scores.length);
  }
  return perGold.length ? perGold.reduce((s, x) => s + x, 0) / perGold.length : null;
}

export const ratio = (num: number, den: number) => (den === 0 ? null : num / den);

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** "83 %", German format; "–" when there is nothing to measure. */
export const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100).toLocaleString("de-DE")} %`);
