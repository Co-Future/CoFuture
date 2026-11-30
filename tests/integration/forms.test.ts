import { beforeAll, describe, expect, it } from "vitest";
import { setUpTeam, signUp, type TestUser } from "./helpers";

type Args = { majority?: "simple" | "two_thirds" | "unanimous"; quorum?: number };

/** Four forms and the path to a decision (ADR 014). Access rules: round-access.test.ts. */
describe("forms", () => {
  let lead: TestUser;
  let tom: TestUser;
  let lars: TestUser;
  let guest: TestUser;
  let teamId: string;

  beforeAll(async () => {
    [lead, tom, lars, guest] = await Promise.all([signUp("f-lead"), signUp("f-tom"), signUp("f-lars"), signUp("f-guest")]);
    ({ teamId } = await setUpTeam(lead, [{ user: tom }, { user: lars }, { user: guest, role: "guest" }], "Formen"));
  });

  const create = (by: TestUser, form: "question" | "poll" | "vote", questions: unknown, o: Args = {}) =>
    by.client.rpc("create_round", {
      p_team_id: teamId,
      p_form: form,
      p_questions: questions as never,
      p_majority: o.majority,
      p_quorum_percent: o.quorum,
    });
  const questionsOf = async (by: TestUser, roundId: string) =>
    (await by.client.from("round_questions").select("*").eq("round_id", roundId).order("position")).data!;
  const save = (by: TestUser, roundId: string, answers: unknown) =>
    by.client.rpc("save_answers", { p_round_id: roundId, p_answers: answers as never });
  const close = (by: TestUser, roundId: string) => by.client.from("rounds").update({ status: "closed" }).eq("id", roundId).select("id");

  it("a question: only the people involved see it, answers right away, no decision", async () => {
    const id = (await create(tom, "question", [{ body: "Wann ist es fertig?", targets: [lars.userId] }])).data!;
    const [q] = await questionsOf(tom, id);
    await save(lars, id, [{ question_id: q.id, body: "Am Freitag." }]);
    expect((await tom.client.from("round_answers").select("body").eq("round_id", id)).data).toEqual([{ body: "Am Freitag." }]);
    expect((await lead.client.from("rounds").select("id").eq("id", id)).data).toEqual([]);
    expect((await lead.client.from("round_answers").select("id").eq("round_id", id)).data).toEqual([]);
    expect((await lead.client.from("round_responses").select("id").eq("round_id", id)).data).toEqual([]);
    expect((await close(lead, id)).data).toEqual([]);
    expect((await close(tom, id)).data).toHaveLength(1);
    const decided = await tom.client.rpc("decide_round", { p_round_id: id, p_body: "Beschluss", p_rationale: "Grund" });
    expect(decided.error?.hint).toBe("no_decision");
    expect((await create(tom, "question", [{ body: "Ich selbst?", targets: [tom.userId] }])).error?.hint).toBe("invalid_target");
  });

  it("a poll: choices are checked, hidden while open and counted on closing", async () => {
    const id = (await create(lead, "poll", [{ body: "Welcher Tag?", answer_type: "single", options: ["Montag", "Dienstag"] }])).data!;
    const [q] = await questionsOf(lead, id);
    expect(q.asked_count).toBe(3);
    expect((await save(tom, id, [{ question_id: q.id, choice: [2] }])).error?.hint).toBe("invalid_choice");
    await save(tom, id, [{ question_id: q.id, choice: [1], comment: "Passt." }]);
    await save(guest, id, [{ question_id: q.id, choice: [1] }]);
    expect((await lead.client.from("round_answers").select("id").eq("round_id", id)).data).toEqual([]);
    expect((await questionsOf(lead, id))[0].option_counts).toBeNull();
    await close(lead, id);
    expect((await questionsOf(lead, id))[0]).toMatchObject({ answered_count: 2, option_counts: [0, 2] });
    const { data } = await tom.client.rpc("round_participation", { p_round_ids: [id] });
    expect(data).toEqual([{ round_id: id, answered: 2, asked: 3 }]);
  });

  it("an accepted vote: the decision keeps the text as voted on and stores its path", async () => {
    const proposal = "Wir führen zwei feste Bürotage ein.";
    const id = (await create(lead, "vote", [{ body: proposal }], { majority: "two_thirds", quorum: 50 })).data!;
    const [q] = await questionsOf(lead, id);
    expect(q.asked_count).toBe(3);
    expect((await save(guest, id, [{ question_id: q.id, choice: [0] }])).error?.hint).toBe("invalid_question");
    await save(lead, id, [{ question_id: q.id, choice: [0] }]);
    await save(tom, id, [{ question_id: q.id, choice: [0] }]);
    await save(lars, id, [{ question_id: q.id, choice: [1] }]);
    await close(lead, id);
    const { data, error } = await lead.client.rpc("decide_round", { p_round_id: id, p_body: "Etwas anderes", p_rationale: "Grund" });
    expect(error).toBeNull();
    expect(data).toMatchObject({ body: proposal, path: "vote", asked_count: 3, answered_count: 3, votes_yes: 2, votes_no: 1, votes_abstain: 0 });
  });

  it("a rejected vote cannot become a decision", async () => {
    const id = (await create(lead, "vote", [{ body: "Wir schaffen das Büro ab." }], { majority: "simple", quorum: 50 })).data!;
    const [q] = await questionsOf(lead, id);
    await save(tom, id, [{ question_id: q.id, choice: [0] }]);
    await save(lars, id, [{ question_id: q.id, choice: [1] }]);
    await close(lead, id);
    const decided = await lead.client.rpc("decide_round", { p_round_id: id, p_body: "Doch", p_rationale: "Grund" });
    expect(decided.error?.hint).toBe("vote_not_accepted");
  });
});
