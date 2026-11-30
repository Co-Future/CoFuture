import { beforeAll, describe, expect, it } from "vitest";
import { setUpTeam, signUp, startExchange, type TestUser } from "./helpers";

/** Access rules from the round_access migration (ADR 014). */
describe("round access", () => {
  let lead: TestUser;
  let tom: TestUser;
  let lars: TestUser;
  let guest: TestUser;
  let teamId: string;

  beforeAll(async () => {
    [lead, tom, lars, guest] = await Promise.all([signUp("a-lead"), signUp("a-tom"), signUp("a-lars"), signUp("a-guest")]);
    ({ teamId } = await setUpTeam(lead, [{ user: tom }, { user: lars }, { user: guest, role: "guest" }], "Rechte"));
  });

  const save = (by: TestUser, roundId: string, answers: unknown) =>
    by.client.rpc("save_answers", { p_round_id: roundId, p_answers: answers as never });

  it("targeted answers and titles stay hidden, rounds and answers are written only by functions", async () => {
    const mixed = await startExchange(lead, teamId, [{ body: "Für alle?" }, { body: "Nur Tom?", targets: [tom.userId] }]);
    await save(tom, mixed.roundId, [{ question_id: mixed.questionIds[1], body: "Geheim" }]);
    await lead.client.from("rounds").update({ status: "closed" }).eq("id", mixed.roundId);
    expect((await lars.client.from("round_responses").select("body").eq("round_id", mixed.roundId)).data).toEqual([]);

    const targeted = await startExchange(lead, teamId, [
      { body: "Nur Tom?", targets: [tom.userId] },
      { body: "Nur Lars?", targets: [lars.userId] },
    ]);
    const { data: round } = await lars.client.from("rounds").select("question").eq("id", targeted.roundId).single();
    expect(round?.question).toBe("Gezielte Fragen");

    expect((await tom.client.from("rounds").insert({ team_id: teamId, question: "Direkt?" })).error?.code).toBe("42501");
    expect((await tom.client.from("responses").delete().eq("round_id", mixed.roundId)).error?.code).toBe("42501");
    expect((await tom.client.from("analysis_job_details").select("raw")).error?.code).toBe("42501");
  });

  it("somebody new can answer after another person removed their answers", async () => {
    const { roundId, questionIds } = await startExchange(lead, teamId, [{ body: "Wie läuft es?" }]);
    const reply = (by: TestUser, body: string) => save(by, roundId, [{ question_id: questionIds[0], body }]);
    expect((await reply(tom, "Gut")).data).toBe("A01");
    expect((await reply(lars, "Auch gut")).data).toBe("A02");
    await reply(tom, "");
    expect((await reply(guest, "Passt")).data).toBe("A03");
  });
});
