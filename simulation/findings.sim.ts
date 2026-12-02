import { describe, it } from "vitest";
import { extractFindings, type Finding } from "@/lib/ai/findings";
import { GOLDEN_FINDINGS } from "./golden/findings";

// pnpm sim:findings: runs the golden dataset against the configured model and prints hit rate,
// precision proxy (findings matching an expectation) and how many findings are literal.
const text = (f: Finding) => [f.title, ...Object.values(f.details).flat()].join(" ").toLowerCase();

describe("findings golden dataset", () => {
  it("measures the extended analysis", async () => {
    let expected = 0;
    let hits = 0;
    let total = 0;
    let matching = 0;
    let literal = 0;
    for (const c of GOLDEN_FINDINGS) {
      const { findings, model, promptVersion } = await extractFindings({ question: c.question, responses: c.responses });
      total += findings.length;
      literal += findings.filter((f) => f.basis === "literal").length;
      for (const e of c.expected) {
        expected++;
        if (findings.some((f) => f.kind === e.kind && e.keywords.every((k) => text(f).includes(k)))) hits++;
      }
      matching += findings.filter((f) => c.expected.some((e) => e.kind === f.kind && e.keywords.every((k) => text(f).includes(k)))).length;
      console.log(`${c.name} (${model}, ${promptVersion}):`, findings.map((f) => `${f.kind}/${f.basis}: ${f.title}`));
    }
    console.log(`Trefferquote ${hits}/${expected}, passende Funde ${matching}/${total}, wörtlich ${literal}/${total}`);
  }, 300_000);
});
