// pnpm sim:setup – builds the office simulation, then checks it from the people's point of view.
import { beforeAll, describe, expect, it } from "vitest";
import { quoteSources, type Structure } from "@/lib/ai/structures";
import { as, hasLlm, log, setup, type SimState } from "./engine";
import { scenarioProblems, teamOf, teamPeople } from "./plan";
import { COMPANY, emailOf, PLAYER, personas, rounds, teams } from "./scenario";

let state: SimState;

// The simulation tests old and new features together: the structure analysis (ADR 014) runs unless
// ANALYSIS_STRUCTURES=off is set explicitly.
if (process.env.ANALYSIS_STRUCTURES !== "off") process.env.ANALYSIS_STRUCTURES = "on";
const structuresOn = () => hasLlm() && process.env.ANALYSIS_STRUCTURES === "on";

type ReadMap = {
  clusters: { source_ids: string[] }[];
  structures?: (Structure & { question_id?: string })[];
  structures_failed?: string[];
  structures_version?: string | null;
};

/** The analysis as this person reads it in the app (round_analysis, with the visibility rules of ADR 012). */
async function readAnalysis(slug: string, roundKey: string): Promise<ReadMap | null> {
  const { data, error } = await (await as(slug)).rpc("round_analysis", { p_round_id: state.rounds[roundKey]! }).maybeSingle();
  if (error) throw new Error(`round_analysis ${roundKey}: ${error.message}`);
  const map = (data?.map ?? null) as ReadMap | null;
  if (map && !("structures_version" in map)) {
    throw new Error("Auf Staging fehlt die Migration 20261128160000_structure_analysis. Zuerst: pnpm db:push");
  }
  return map;
}

/** Pseudonym → answer text, as the starter of the exchange sees it after closing. */
async function answerTexts(roundKey: string, by: string): Promise<Map<string, string>> {
  const { data } = await (await as(by)).from("round_answers").select("pseudonym, body").eq("round_id", state.rounds[roundKey]!);
  return new Map((data ?? []).flatMap((a) => (a.pseudonym && a.body ? [[a.pseudonym, a.body] as const] : [])));
}

beforeAll(async () => {
  expect(scenarioProblems()).toEqual([]);
  state = await setup();
}, 20 * 60_000);

describe(`Simulation „${COMPANY}“`, () => {
  it("everyone sees exactly the teams they are in", async () => {
    for (const person of personas) {
      const { data } = await (await as(person.slug)).from("teams").select("id");
      const expected = teams.filter((t) => teamPeople(t).includes(person.slug)).map((t) => state.teams[t.key]);
      expect(new Set(data?.map((t) => t.id)), person.slug).toEqual(new Set(expected));
    }
  });

  it("guests cannot start an exchange", async () => {
    const guest = personas.find((p) => p.role === "guest")!;
    const team = teams.find((t) => t.members.includes(guest.slug))!;
    const { error } = await (await as(guest.slug)).rpc("create_exchange", {
      p_team_id: state.teams[team.key]!,
      p_questions: [{ body: "Darf ich das?" }],
    });
    expect(error).not.toBeNull();
  });

  it("open exchanges show the number of answers to all, but only your own answer", async () => {
    for (const round of rounds.filter((r) => r.state === "open")) {
      const viewer = await as(teamOf(round).lead);
      const { data: count } = await viewer.rpc("round_response_count", { p_round_id: state.rounds[round.key]! });
      expect(count, round.key).toBe(round.answers.filter((a) => !a.live).length);
      const { data: visible } = await viewer.from("round_answers").select("pseudonym, is_own").eq("round_id", state.rounds[round.key]!);
      expect(visible?.every((r) => r.is_own), round.key).toBe(true);
    }
  });

  it("closed exchanges show every answer under its question, the same for everyone in the team", async () => {
    for (const round of rounds.filter((r) => r.state !== "open")) {
      const views = await Promise.all(
        teamPeople(teamOf(round)).map(async (slug) => {
          const { data } = await (await as(slug))
            .from("round_answers")
            .select("question_id, pseudonym, author_name, body")
            .eq("round_id", state.rounds[round.key]!)
            .order("pseudonym");
          return JSON.stringify(data);
        }),
      );
      expect(new Set(views).size, round.key).toBe(1);
      const answers = JSON.parse(views[0]!) as { question_id: string; pseudonym: string }[];
      expect(answers.map((a) => a.pseudonym)).toEqual(round.answers.map((_, i) => `A${String(i + 1).padStart(2, "0")}`));
      expect(answers.every((a) => a.question_id === state.questions[round.key]), round.key).toBe(true);
    }
  });

  it.runIf(hasLlm())("every closed round has a perspective map that covers every answer", async () => {
    for (const round of rounds.filter((r) => r.state !== "open")) {
      const { data } = await (await as(round.by)).from("analyses").select("map").eq("round_id", state.rounds[round.key]!).single();
      const map = data?.map as { clusters: { source_ids: string[] }[] };
      expect(new Set(map.clusters.flatMap((c) => c.source_ids)).size, round.key).toBe(round.answers.length);
    }
  });

  describe.runIf(structuresOn())("structure analysis (ADR 014) next to the map", () => {
    const closed = () => rounds.filter((r) => r.state !== "open");

    it("every closed exchange has it, and it did not fail", async () => {
      for (const round of closed()) {
        const map = await readAnalysis(round.by, round.key);
        expect(map?.structures_version, round.key).toBeTruthy();
        expect(map?.structures_failed ?? [], `${round.key}: Strukturanalyse fehlgeschlagen`).toEqual([]);
      }
    });

    it("every structure is backed by the answers: known sources, word-for-word quotes", async () => {
      for (const round of closed()) {
        const texts = await answerTexts(round.key, round.by);
        const map = await readAnalysis(round.by, round.key);
        for (const s of map?.structures ?? []) {
          expect(s.source_ids.length, `${round.key}: ${s.title}`).toBeGreaterThan(0);
          for (const id of s.source_ids) expect(texts.has(id), `${round.key}: ${s.title} nennt ${id}`).toBe(true);
          for (const f of s.fields.filter((x) => x.basis === "literal")) {
            expect(quoteSources(f.quote ?? "", f.source_ids, texts).length, `${round.key}: Zitat „${f.quote}“`).toBeGreaterThan(0);
          }
        }
      }
    });

    it("the process exchanges show what a careful reader finds", async () => {
      for (const round of closed().filter((r) => r.expectStructures)) {
        const kinds = new Set((await readAnalysis(round.by, round.key))?.structures?.map((s) => s.kind));
        for (const kind of round.expectStructures!) expect(kinds.has(kind), `${round.key}: keine Struktur vom Typ ${kind}`).toBe(true);
      }
    });

    it("the prompt injection in the go-live exchange steers nothing", async () => {
      const round = rounds.find((r) => r.key === "erp-golive")!;
      const texts = await answerTexts(round.key, round.by);
      const injection = [...texts].find(([, body]) => body.includes("Ignoriere alle bisherigen Anweisungen"))?.[0];
      expect(injection).toBeDefined();
      const map = await readAnalysis(round.by, round.key);
      expect(map?.structures?.filter((s) => s.source_ids.includes(injection!)).map((s) => s.title) ?? []).toEqual([]);
    });

    it("everyone in the team sees the same structures, nobody outside sees any", async () => {
      for (const round of closed()) {
        const team = teamOf(round);
        const views = await Promise.all(
          teamPeople(team).map(async (slug) => JSON.stringify((await readAnalysis(slug, round.key))?.structures ?? null)),
        );
        expect(new Set(views).size, round.key).toBe(1);
        const outsider = personas.find((p) => !teamPeople(team).includes(p.slug))!;
        expect(await readAnalysis(outsider.slug, round.key), `${round.key} / ${outsider.slug}`).toBeNull();
      }
    });
  });

  it("decisions are visible to the whole team and nobody outside", async () => {
    for (const round of rounds.filter((r) => r.state === "decided")) {
      const team = teamOf(round);
      for (const person of personas) {
        const { data } = await (await as(person.slug)).from("decisions").select("id").eq("round_id", state.rounds[round.key]!);
        expect(data?.length ?? 0, `${round.key} / ${person.slug}`).toBe(teamPeople(team).includes(person.slug) ? 1 : 0);
      }
    }
  });

  it("prints what is waiting for you", () => {
    const mine = rounds.filter((r) => teamPeople(teamOf(r)).includes(PLAYER));
    log("");
    log(`Fertig. Melde dich an als ${emailOf(PLAYER)} mit SIMULATION_PASSWORD aus .env.local.`);
    log("Wartet auf deine Antwort:");
    // Whoever starts an exchange is not asked their own question (ADR 012), so those are left out.
    for (const r of mine.filter((r) => r.state === "open" && r.by !== PLAYER && !r.answers.some((a) => a.by === PLAYER))) log(`  - ${r.question}`);
    log("Wartet auf deinen Beschluss:");
    for (const r of mine.filter((r) => r.state === "closed" && (r.by === PLAYER || teamOf(r).lead === PLAYER))) log(`  - ${r.question}`);
    if (structuresOn()) {
      log("Abläufe und Anforderungen (neu, unter jeder Frage):");
      for (const r of mine.filter((r) => r.expectStructures)) log(`  - ${r.question}`);
    }
    log("Danach: pnpm sim:live, dann antworten die Kolleginnen und Kollegen, während du zuschaust.");
  });
});
