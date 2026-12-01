import { beforeAll, describe, expect, it } from "vitest";
import { setUpTeam, signUp, type TestUser } from "./helpers";

type Form = "exchange" | "question" | "poll" | "vote";

/** Anonymous rounds (ADR 014, step 10b): the database hides who answered what and enforces the thresholds. */
describe("anonymous rounds", () => {
  let lead: TestUser;
  let members: TestUser[];
  let guest: TestUser;
  let teamId: string;

  beforeAll(async () => {
    [lead, guest, ...members] = await Promise.all([
      signUp("an-lead"),
      signUp("an-guest"),
      ...["a", "b", "c", "d", "e"].map((n) => signUp(`an-${n}`)),
    ]);
    ({ teamId } = await setUpTeam(lead, [...members.map((user) => ({ user })), { user: guest, role: "guest" }], "Anonym"));
  });

  const create = (by: TestUser, form: Form, questions: unknown, anonymous?: boolean, vote = false) =>
    by.client.rpc("create_round", {
      p_team_id: teamId,
      p_form: form,
      p_questions: questions as never,
      p_majority: vote ? "simple" : undefined,
      p_quorum_percent: vote ? 50 : undefined,
      p_anonymous: anonymous,
    });
  const roundOf = async (by: TestUser, id: string) => (await by.client.from("rounds").select("*").eq("id", id).single()).data!;
  const questionsOf = async (by: TestUser, id: string) =>
    (await by.client.from("round_questions").select("*").eq("round_id", id).order("position")).data!;
  const save = (by: TestUser, id: string, answers: unknown) =>
    by.client.rpc("save_answers", { p_round_id: id, p_answers: answers as never });
  const close = (by: TestUser, id: string) => by.client.from("rounds").update({ status: "closed" }).eq("id", id).select("id");

  it("defaults: a vote is anonymous from 5 eligible voters, a poll with names", async () => {
    const vote = (await create(lead, "vote", [{ body: "Wir testen anonym." }], undefined, true)).data!;
    expect((await roundOf(lead, vote)).is_anonymous).toBe(true);
    const poll = (await create(lead, "poll", [{ body: "Passt Montag?", answer_type: "yes_no" }])).data!;
    expect((await roundOf(lead, poll)).is_anonymous).toBe(false);
  });

  it("anonymous needs 5 people asked, the same questions for all, and never for a question", async () => {
    const few = await create(lead, "poll", [{ body: "Klein?", answer_type: "yes_no", targets: [members[0].userId, members[1].userId] }], true);
    expect(few.error?.hint).toBe("too_few_for_anonymous");
    const mixed = await create(lead, "exchange", [{ body: "Alle?" }, { body: "Nur eine?", targets: [members[0].userId] }], true);
    expect(mixed.error?.hint).toBe("anonymous_same_people");
    const question = await create(lead, "question", [{ body: "Wann?", targets: [members[0].userId] }], true);
    expect(question.error?.hint).toBe("anonymous_not_allowed");
  });

  it("below 5 participants: no counts, no answers, no decision", async () => {
    const id = (await create(lead, "poll", [{ body: "Mehr Homeoffice?", answer_type: "yes_no" }], true)).data!;
    const [q] = await questionsOf(lead, id);
    for (const m of members.slice(0, 4)) await save(m, id, [{ question_id: q.id, choice: [0] }]);
    await close(lead, id);
    expect((await roundOf(lead, id)).answered_count).toBe(4);
    expect((await questionsOf(lead, id))[0]).toMatchObject({ answered_count: 4, option_counts: null });
    expect((await lead.client.rpc("anonymous_round_answers", { p_round_id: id })).data).toEqual([]);
    const decided = await lead.client.rpc("decide_round", { p_round_id: id, p_body: "Ja", p_rationale: "Grund" });
    expect(decided.error?.hint).toBe("below_threshold");
  });

  it("after closing: answers without author, per question, only for questions with 5 answers", async () => {
    const id = (await create(lead, "exchange", [{ body: "Was läuft gut?" }, { body: "Was fehlt?" }], true)).data!;
    const [q1, q2] = await questionsOf(lead, id);
    for (const [i, m] of members.entries()) {
      const answers = [{ question_id: q1.id, body: `Gut ${i}` }];
      if (i < 4) answers.push({ question_id: q2.id, body: `Fehlt ${i}` });
      expect((await save(m, id, answers)).error).toBeNull();
    }
    // While open: only your own answer.
    expect((await members[0].client.from("round_answers").select("body").eq("round_id", id)).data).toHaveLength(2);
    expect((await lead.client.from("round_answers").select("body").eq("round_id", id)).data).toEqual([]);

    await close(lead, id);
    const round = await roundOf(lead, id);
    expect(round).toMatchObject({ answered_count: 5, is_anonymous: true });
    const { data: rows } = await members[0].client.rpc("anonymous_round_answers", { p_round_id: id });
    expect(rows).toHaveLength(5);
    expect(new Set(rows!.map((r) => r.question_id))).toEqual(new Set([q1.id]));
    expect(rows!.map((r) => r.source_id).sort()).toEqual(["A01", "A02", "A03", "A04", "A05"]);
    expect(Object.keys(rows![0]).sort()).toEqual(["body", "choice", "comment", "question_id", "source_id"]);
    // The link to people is gone, for everyone, the authors included.
    expect((await members[0].client.from("round_answers").select("id").eq("round_id", id)).data).toEqual([]);
    expect((await members[0].client.from("responses").select("id").eq("round_id", id)).data).toEqual([]);
    expect((await guest.client.from("anonymous_answers").select("id")).error).not.toBeNull();
    // Fixed after the start.
    await lead.client.from("rounds").update({ is_anonymous: false }).eq("id", id);
    expect((await roundOf(lead, id)).is_anonymous).toBe(true);
  });

  it("an anonymous vote with 5 participants counts and keeps 'anonymous' in the decision path", async () => {
    const id = (await create(lead, "vote", [{ body: "Freitags kurze Runde." }], undefined, true)).data!;
    const [q] = await questionsOf(lead, id);
    expect(q.asked_count).toBe(6);
    for (const m of members) await save(m, id, [{ question_id: q.id, choice: [0] }]);
    await close(lead, id);
    expect(await roundOf(lead, id)).toMatchObject({ answered_count: 5, vote_accepted: true });
    expect((await questionsOf(lead, id))[0].option_counts).toEqual([5, 0, 0]);
    const { data, error } = await lead.client.rpc("decide_round", { p_round_id: id, p_body: "", p_rationale: "Klare Mehrheit" });
    expect(error).toBeNull();
    expect(data).toMatchObject({ path: "vote", is_anonymous: true, votes_yes: 5 });
  });

  it("clarifications in anonymous rounds show no name to the starter", async () => {
    const id = (await create(lead, "poll", [{ body: "Neuer Termin?", answer_type: "yes_no" }], true)).data!;
    const asked = await members[0].client.from("round_clarifications").insert({ round_id: id, author_id: members[0].userId, body: "Welche Woche?" });
    expect(asked.error).toBeNull();
    const { data } = await lead.client.from("round_clarifications_public").select("author_name, is_own").eq("round_id", id);
    expect(data).toEqual([{ author_name: null, is_own: false }]);
  });
});
