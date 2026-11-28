import { beforeAll, describe, expect, it } from "vitest";
import { createAdminClient } from "@/lib/db/admin";
import { setUpTeam, signUp, startExchange, type TestUser } from "./helpers";

/**
 * Structure analysis (ADR 014) through round_analysis(): the same visibility as the clusters (ADR 012).
 * The map is written with the admin client, as the analysis job does; no model is called here.
 */
describe("structures in round_analysis", () => {
  let lead: TestUser;
  let tom: TestUser;
  let lars: TestUser;
  let roundId: string;
  let qAll: string;
  let qTom: string;

  const structure = (questionId: string, title: string) => ({
    question_id: questionId,
    kind: "problem",
    title,
    summary: "S",
    theme: null,
    source_ids: ["A01"],
    fields: [],
    variants: [],
    incomplete: false,
    severity: "medium",
    user_story: null,
    mentions: 1,
  });

  beforeAll(async () => {
    [lead, tom, lars] = await Promise.all([signUp("st-lead"), signUp("st-tom"), signUp("st-lars")]);
    const { teamId } = await setUpTeam(lead, [{ user: tom }, { user: lars }], "Strukturen");
    ({
      roundId,
      questionIds: [qAll, qTom],
    } = await startExchange(lead, teamId, ["Wie läuft der Wareneingang?", { body: "Nur für Tom: Was hakt nachts?", targets: [tom.userId] }]));
    await lead.client.from("rounds").update({ status: "closed" }).eq("id", roundId);

    const { error } = await createAdminClient()
      .from("analyses")
      .upsert(
        {
          round_id: roundId,
          map: {
            clusters: [],
            open_questions: [],
            overviews: [],
            structures: [structure(qAll, "Lieferschein fehlt"), structure(qTom, "Nachts allein")],
            structure_overviews: [
              { question_id: qAll, text: "Am Tor hakt es.", source_ids: ["A01"] },
              { question_id: qTom, text: "Nachts fehlt Kontrolle.", source_ids: ["A01"] },
            ],
            structures_failed: [qTom],
            structures_version: "v3",
          },
          provider: "test",
          model: "test",
          prompt_version: "v2",
          response_count: 1,
          covered_count: 1,
        },
        { onConflict: "round_id" },
      );
    if (error) throw error;
  });

  const read = async (user: TestUser) => {
    const { data, error } = await user.client.rpc("round_analysis", { p_round_id: roundId }).maybeSingle();
    if (error) throw error;
    return data?.map as {
      structures: { title: string }[];
      structure_overviews: { question_id: string }[];
      structures_failed: string[];
      structures_version: string | null;
    };
  };

  it("shows the structures of a targeted question to its target and the starter", async () => {
    for (const user of [lead, tom]) {
      const map = await read(user);
      expect(map.structures.map((s) => s.title)).toEqual(["Lieferschein fehlt", "Nachts allein"]);
      expect(map.structures_failed).toEqual([qTom]);
      expect(map.structures_version).toBe("v3");
    }
  });

  it("hides them, their summary and their status from everyone else in the team", async () => {
    const map = await read(lars);
    expect(map.structures.map((s) => s.title)).toEqual(["Lieferschein fehlt"]);
    expect(map.structure_overviews.map((o) => o.question_id)).toEqual([qAll]);
    expect(map.structures_failed).toEqual([]);
  });
});
