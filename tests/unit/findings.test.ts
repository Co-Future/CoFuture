import { describe, expect, it } from "vitest";
import { finalizeFindings } from "@/lib/ai/findings";

const responses = [
  { id: "A01", text: "Wenn eine Reklamation reinkommt, schreibe ich sie in Excel, dann geht sie per Mail an den Innendienst. Das dauert oft drei Tage." },
  { id: "A02", text: "Wir brauchen eine Übersicht, wo jede Reklamation gerade steht." },
];
const base = { trigger: "", steps: [], actors: [], pain_point: "", actor: "", goal: "", benefit: "", description: "", quote: "", severity: "medium" as const };

describe("KI-Pipeline: Abläufe und Anforderungen", () => {
  it("keeps literal only with a quote found in a source answer", () => {
    const out = finalizeFindings(
      [
        { ...base, kind: "requirement", title: "Statusübersicht für Reklamationen", basis: "literal", quote: "eine Übersicht, wo jede Reklamation gerade steht", source_ids: ["A02"], description: "Status je Reklamation sehen" },
        { ...base, kind: "problem", title: "Erfundenes Zitat", basis: "literal", quote: "alles ist kaputt", source_ids: ["A01"], description: "Lange Laufzeit" },
      ],
      responses,
    );
    expect(out.map((f) => [f.title, f.basis, f.quote])).toEqual([
      ["Statusübersicht für Reklamationen", "literal", "eine Übersicht, wo jede Reklamation gerade steht"],
      ["Erfundenes Zitat", "derived", null],
    ]);
  });

  it("drops findings without source and incomplete processes; sorts by severity", () => {
    const out = finalizeFindings(
      [
        { ...base, kind: "process", title: "Reklamation erfassen", basis: "derived", source_ids: ["a1"], trigger: "Reklamation kommt rein", steps: ["In Excel erfassen", "Per Mail an Innendienst"], actors: ["Vertrieb"], pain_point: "dauert drei Tage", severity: "high" },
        { ...base, kind: "process", title: "Nur ein Schritt", basis: "derived", source_ids: ["A01"], trigger: "X", steps: ["Y"] },
        { ...base, kind: "use_case", title: "Ohne Quelle", basis: "derived", source_ids: ["A09"], actor: "Innendienst", goal: "Status sehen" },
        { ...base, kind: "problem", title: "Medienbruch", basis: "derived", source_ids: ["A01"], description: "Excel und Mail", severity: "low" },
      ],
      responses,
    );
    expect(out.map((f) => f.title)).toEqual(["Reklamation erfassen", "Medienbruch"]);
    expect(out[0].source_ids).toEqual(["A01"]);
    expect(out[0].details).toMatchObject({ steps: ["In Excel erfassen", "Per Mail an Innendienst"], pain_point: "dauert drei Tage" });
  });
});
