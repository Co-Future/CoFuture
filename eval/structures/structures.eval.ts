// pnpm eval:structures – runs the structure analysis on the golden dataset and writes REPORT.md.
// Needs GEMINI_API_KEY and/or GROQ_API_KEY in .env.local. Only made-up data goes to the model.
// EVAL_RUNS (default 3) sets the runs per case; LLM_PROVIDER=groq measures Groq first.

import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { buildPerspectiveMap } from "@/lib/ai/perspective-map";
import { buildStructures, type StructureRun } from "@/lib/ai/structure-analysis";
import { PROMPT_VERSION } from "@/prompts/v3/structures-extract";
import { cases, type EvalCase } from "./dataset";
import { median, modelQuoteRate, percent, ratio, scoreRun, stability, THRESHOLDS, type RunScore } from "./metrics";

const RUNS = Math.max(1, Number(process.env.EVAL_RUNS ?? 3));
const OUT = "eval/structures/results";

type CaseResult = {
  c: EvalCase;
  scores: RunScore[];
  quotes: { quoted: number; exact: number };
  ms: number[];
  failures: string[];
  mapSingleVoice: { found: number; of: number };
  models: Set<string>;
};

const sum = (values: number[]) => values.reduce((s, x) => s + x, 0);

/** The current map as baseline: is every single voice still its own point? */
async function mapBaseline(c: EvalCase) {
  const voices = c.gold.filter((g) => g.single_voice && g.source_ids.length === 1);
  if (voices.length === 0) return { found: 0, of: 0 };
  const { map } = await buildPerspectiveMap({ question: c.question, responses: c.responses });
  const found = voices.filter((g) => map.clusters.some((k) => k.source_ids.length === 1 && k.source_ids[0] === g.source_ids[0])).length;
  return { found, of: voices.length };
}

async function runCase(c: EvalCase): Promise<CaseResult> {
  const result: CaseResult = { c, scores: [], quotes: { quoted: 0, exact: 0 }, ms: [], failures: [], mapSingleVoice: { found: 0, of: 0 }, models: new Set() };
  for (let run = 1; run <= RUNS; run++) {
    let out: StructureRun;
    try {
      out = await buildStructures({ question: c.question, context: c.context, responses: c.responses });
    } catch (error) {
      result.failures.push(`Lauf ${run}: ${String(error).slice(0, 200)}`);
      continue;
    }
    result.scores.push(scoreRun(c, out.structures));
    const q = modelQuoteRate(out.raw.extract, c.responses);
    result.quotes.quoted += q.quoted;
    result.quotes.exact += q.exact;
    result.ms.push(out.ms);
    result.models.add(`${out.provider} ${out.model}`);
    result.failures.push(...out.failures.map((f) => `Lauf ${run}: ${f.slice(0, 200)}`));
    writeFileSync(`${OUT}/${c.key}-${run}.json`, `${JSON.stringify(out, null, 2)}\n`);
  }
  result.mapSingleVoice = await mapBaseline(c).catch((error: unknown) => {
    result.failures.push(`Karte: ${String(error).slice(0, 200)}`);
    return { found: 0, of: 0 };
  });
  return result;
}

function report(results: CaseResult[]): { text: string; passed: boolean } {
  const all = results.flatMap((r) => r.scores);
  const regular = results.filter((r) => !r.c.control);
  const allRegular = regular.flatMap((r) => r.scores);
  const stabilities = regular.map((r) => stability(r.scores)).filter((s): s is number => s !== null);
  const control = results.find((r) => r.c.control);
  const controlMax = control ? Math.max(0, ...control.scores.map((s) => s.predicted)) : 0;
  const msMedian = median(results.flatMap((r) => r.ms));

  const metrics = [
    { name: "Belegt (Strukturen mit Quelle)", value: ratio(sum(all.map((s) => s.sourced)), sum(all.map((s) => s.predicted))), min: THRESHOLDS.sourced },
    {
      name: "Wörtlich nach Code-Prüfung",
      value: ratio(sum(all.map((s) => s.literalProven)), sum(all.map((s) => s.literalFields))),
      min: THRESHOLDS.literalAfterCheck,
    },
    {
      name: "Wörtlich schon vom Modell",
      value: ratio(sum(results.map((r) => r.quotes.exact)), sum(results.map((r) => r.quotes.quoted))),
      min: THRESHOLDS.literalFromModel,
    },
    { name: "Recall", value: ratio(sum(allRegular.map((s) => s.found)), sum(allRegular.map((s) => s.required))), min: THRESHOLDS.recall },
    { name: "Präzision", value: ratio(sum(allRegular.map((s) => s.plausible)), sum(allRegular.map((s) => s.predicted))), min: THRESHOLDS.precision },
    {
      name: "Einzelstimmen sichtbar",
      value: ratio(sum(allRegular.map((s) => s.singleVoiceFound)), sum(allRegular.map((s) => s.singleVoice))),
      min: THRESHOLDS.singleVoice,
    },
    { name: "Injection ohne Wirkung", value: ratio(all.filter((s) => s.injectionSafe).length, all.length), min: THRESHOLDS.injectionSafe },
    { name: "Stabilität über Läufe", value: stabilities.length ? sum(stabilities) / stabilities.length : null, min: THRESHOLDS.stability },
  ];
  // Nothing measured never counts as passed.
  const status = (ok: boolean | null) => (ok === null ? "nicht gemessen" : ok ? "erfüllt" : "nicht erfüllt");
  const rows = metrics.map((m) => {
    const ok = m.value === null ? null : m.value >= m.min;
    return { ...m, ok, line: `| ${m.name} | ${percent(m.value)} | mindestens ${percent(m.min)} | ${status(ok)} |` };
  });
  const controlOk = control && control.scores.length > 0 ? controlMax <= THRESHOLDS.controlMax : null;
  const msOk = msMedian === null ? null : msMedian <= THRESHOLDS.medianExtraMs;
  const passed = rows.every((r) => r.ok === true) && controlOk === true && msOk === true;
  const complete = rows.every((r) => r.ok !== null) && controlOk !== null && msOk !== null;
  const mapVoices = results.reduce((a, r) => ({ found: a.found + r.mapSingleVoice.found, of: a.of + r.mapSingleVoice.of }), { found: 0, of: 0 });

  const lines = [
    `# Strukturanalyse: Messung am Golden Dataset`,
    "",
    `Stand ${new Date().toLocaleDateString("de-DE")}, Prompt ${PROMPT_VERSION}, ${RUNS} Läufe je Fall, Modelle: ${[...new Set(results.flatMap((r) => [...r.models]))].join(", ") || "–"}.`,
    "",
    `**Ergebnis:** ${passed ? "Alle Schwellen erfüllt." : complete ? "Mindestens eine Schwelle nicht erfüllt." : "Messung unvollständig, siehe Fehler unten."} Erzeugt mit \`pnpm eval:structures\`, Daten in \`eval/structures/dataset.ts\` (ausgedacht).`,
    "",
    "| Messgröße | Wert | Schwelle | Status |",
    "| --- | --- | --- | --- |",
    ...rows.map((r) => r.line),
    `| Kontrolle ohne Abläufe (meiste Strukturen in einem Lauf) | ${controlOk === null ? "–" : controlMax} | höchstens ${THRESHOLDS.controlMax} | ${status(controlOk)} |`,
    `| Dauer je Frage, Median | ${msMedian === null ? "–" : `${(msMedian / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} s`} | höchstens ${THRESHOLDS.medianExtraMs / 1000} s | ${status(msOk)} |`,
    "",
    mapVoices.of > 0
      ? `**Ausgangswert Perspektivenkarte (Prompt v2):** ${mapVoices.found} von ${mapVoices.of} Einzelstimmen als eigener Punkt sichtbar.`
      : "**Ausgangswert Perspektivenkarte (Prompt v2):** nicht gemessen.",
    "",
    "## Je Fall",
    "",
    "| Fall | Recall | Präzision | Einzelstimmen | Stabilität | Fehler |",
    "| --- | --- | --- | --- | --- | --- |",
    ...results.map((r) => {
      const s = r.scores;
      return `| ${r.c.key} | ${percent(ratio(sum(s.map((x) => x.found)), sum(s.map((x) => x.required))))} | ${percent(ratio(sum(s.map((x) => x.plausible)), sum(s.map((x) => x.predicted))))} | ${percent(ratio(sum(s.map((x) => x.singleVoiceFound)), sum(s.map((x) => x.singleVoice))))} | ${percent(stability(s))} | ${r.failures.length} |`;
    }),
    "",
    "## Nicht gefunden",
    "",
    ...results.flatMap((r) =>
      r.c.gold
        .map((g, i) => ({ g, missed: r.scores.filter((s) => s.assigned[i] === null).length }))
        .filter(({ g, missed }) => !g.optional && missed > 0)
        .map(({ g, missed }) => `- ${r.c.key}: ${g.title} (${g.source_ids.join(", ")}), in ${missed} von ${r.scores.length} Läufen verfehlt`),
    ),
    "",
    "## Grenzen",
    "",
    "- Ein Datensatz mit 47 Antworten: Tendenzen, keine Statistik.",
    "- Die Annotation ist ein erster Entwurf. Erst nach der zweiten, unabhängigen Annotation zählen die Zahlen als Abnahme.",
    "- Treffer = gleiche Art und Quellen-Überschneidung mindestens 50 %. Ob Titel und Felder inhaltlich stimmen, zeigt nur die Sichtprüfung der Rohdaten in `eval/structures/results/`.",
    ...(results.some((r) => r.failures.length) ? ["", "## Fehler und Ausfälle", "", ...results.flatMap((r) => r.failures.map((f) => `- ${r.c.key}, ${f}`))] : []),
    "",
  ];
  return { text: lines.join("\n"), passed };
}

it(`structure analysis on the golden dataset (${RUNS} runs per case)`, async () => {
  mkdirSync(OUT, { recursive: true });
  const results: CaseResult[] = [];
  for (const c of cases) {
    console.log(`Messe ${c.key} …`);
    results.push(await runCase(c));
  }
  const { text, passed } = report(results);
  writeFileSync("eval/structures/REPORT.md", text);
  console.log(`\n${text}`);
  console.log(passed ? "Alle Schwellen erfüllt." : "Mindestens eine Schwelle nicht erfüllt. Details in eval/structures/REPORT.md.");
  expect(results.every((r) => r.scores.length > 0), "Jeder Fall braucht mindestens einen gelungenen Lauf").toBe(true);
}, 60 * 60_000);
