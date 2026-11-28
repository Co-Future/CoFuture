import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuestionStructures } from "@/components/rounds/question-structures";
import type { Structure } from "@/lib/ai/structures";

/** What people see of the structure analysis: sources, marked readings, states in words. Made-up data. */

const process: Structure = {
  kind: "process",
  title: "Wareneingang am Tor",
  summary: "Vom Tor bis zur Rampe.",
  theme: null,
  source_ids: ["A01", "A02"],
  fields: [
    { key: "trigger", value: "LKW meldet sich", basis: "literal", quote: "Der LKW meldet sich am Tor", source_ids: ["A01"] },
    { key: "step", value: "Rampe zuweisen", basis: "derived", quote: null, source_ids: ["A01"] },
  ],
  variants: [{ text: "Kühlware direkt ins Kühllager", source_ids: ["A02"] }],
  incomplete: true,
  severity: "high",
  user_story: null,
  mentions: 2,
};

const render = (props: Partial<Parameters<typeof QuestionStructures>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(QuestionStructures, {
      structures: [process],
      overview: null,
      failed: false,
      names: { A01: "Henrik Lange", A02: "Tobias Brandt", A03: "Lukas Meier" },
      answerIds: ["A01", "A02", "A03"],
      ...props,
    }),
  );

describe("QuestionStructures", () => {
  it("shows kind, weight, quote, marked readings and who it comes from", () => {
    const html = render();
    expect(html).toContain("Ablauf");
    expect(html).toContain("2 von 3 Antworten");
    expect(html).toContain("„Der LKW meldet sich am Tor“");
    expect(html).toContain("gedeutet");
    expect(html).toContain("Henrik Lange");
    expect(html).toContain("unvollständig beschrieben");
    expect(html).toContain("Einschätzung von AsyncMeet");
    expect(html).toContain("Kühlware direkt ins Kühllager");
  });

  it("says in words when nothing was found and when the analysis failed", () => {
    expect(render({ structures: [] })).toContain("keine Abläufe, Probleme oder Anforderungen");
    expect(render({ failed: true })).toContain("konnten keine Abläufe und Anforderungen erkannt werden");
  });

  it("never shows a pseudonym in place of a name", () => {
    expect(render()).not.toMatch(/>A0\d</);
  });
});
