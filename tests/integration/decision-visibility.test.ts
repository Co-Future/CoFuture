import { beforeAll, describe, expect, it } from "vitest";
import { createAdminClient } from "@/lib/db/admin";
import { loadDecisionContext } from "@/lib/decisions/context";
import { answer, setUpTeam, signUp, startExchange, type TestUser } from "./helpers";

/** A decision is visible only to people who see every question of its round (ADR 014). */
describe("decision visibility", () => {
  const admin = createAdminClient();
  const word = `Zimtstern${crypto.randomUUID().slice(0, 8)}`;
  let owner: TestUser; // team lead, not asked the targeted question
  let starter: TestUser;
  let tom: TestUser; // target
  let lars: TestUser; // sees only the question for everyone
  let outsider: TestUser;
  let orgId: string;
  let teamId: string;
  let roundId: string;
  let decisionId: string;

  const decide = (by: TestUser, id: string, body = `Beschluss ${word}`) =>
    by.client.rpc("decide_round", { p_round_id: id, p_body: body, p_rationale: "Vertraulicher Grund" });
  const close = (by: TestUser, id: string) => by.client.from("rounds").update({ status: "closed" }).eq("id", id);
  const decisionsOf = async (u: TestUser, id: string) =>
    (await u.client.from("decisions").select("id").eq("round_id", id)).data ?? [];
  const dictate = (u: TestUser) =>
    u.client.from("analysis_jobs").insert({
      kind: "transcribe",
      round_id: roundId,
      payload: { path: `${u.userId}/${crypto.randomUUID()}.webm`, mime: "audio/webm", durationMs: 1000, purpose: "decision" },
    });

  beforeAll(async () => {
    [owner, starter, tom, lars, outsider] = await Promise.all(
      ["v-owner", "v-starter", "v-tom", "v-lars", "v-out"].map((name) => signUp(name)),
    );
    ({ orgId, teamId } = await setUpTeam(owner, [{ user: starter }, { user: tom }, { user: lars }], "Sichtbarkeit"));
    const mixed = await startExchange(starter, teamId, ["Für alle?", { body: "Nur Tom?", targets: [tom.userId] }]);
    roundId = mixed.roundId;
    await answer(tom, roundId, mixed.questionIds[1], "Geheim");
    await close(starter, roundId);
  });

  it("a team lead who does not see every question cannot decide, dictate or get proposals", async () => {
    expect((await decide(owner, roundId)).error?.hint).toBe("hidden_questions");
    expect((await dictate(owner)).error?.code).toBe("42501");
    expect(await loadDecisionContext(owner.client, roundId, owner.userId)).toMatchObject({
      ok: false,
      code: "hidden_questions",
    });
    expect((await dictate(starter)).error).toBeNull();
  });

  it("table, read receipts and counts follow the same rule", async () => {
    const { data, error } = await decide(starter, roundId);
    expect(error).toBeNull();
    decisionId = data!.id;

    for (const u of [starter, tom]) expect(await decisionsOf(u, roundId)).toHaveLength(1);
    for (const u of [owner, lars, outsider]) {
      expect(await decisionsOf(u, roundId)).toEqual([]);
      expect((await u.client.rpc("decision_read_count", { p_decision_id: decisionId })).data).toEqual([]);
      const read = await u.client.from("decision_reads").insert({ decision_id: decisionId, user_id: u.userId });
      expect(read.error?.code).toBe("42501");
    }

    expect((await tom.client.from("decision_reads").insert({ decision_id: decisionId, user_id: tom.userId })).error).toBeNull();
    // Only the starter and Tom count, not the whole team.
    expect((await tom.client.rpc("decision_read_count", { p_decision_id: decisionId })).data).toEqual([
      { read_count: 2, member_count: 2 },
    ]);
  });

  it("the knowledge store finds the decision only for people who may see it", async () => {
    // A made-up vector, so the search by meaning is tested without calling a model.
    const vector = `[${[1, ...Array(767).fill(0)].join(",")}]`;
    const { error } = await admin
      .from("knowledge_items")
      .update({ embedding: vector, embedding_model: "test" })
      .eq("decision_id", decisionId);
    expect(error).toBeNull();
    const search = async (u: TestUser, query: string, embedding?: string) =>
      ((await u.client.rpc("search_knowledge", { p_organization_id: orgId, p_query: query, p_embedding: embedding })).data ?? []).filter(
        (hit) => hit.round_id === roundId && hit.kind === "decision",
      );

    for (const u of [starter, tom]) {
      expect(await search(u, word)).toHaveLength(1);
      expect(await search(u, "nichtvorhanden", vector)).toHaveLength(1);
    }
    for (const u of [owner, lars, outsider]) {
      // The answer from AsyncMeet reads search hits and this table, both with the rights of the person.
      const { data } = await u.client.from("knowledge_items").select("id").eq("decision_id", decisionId);
      expect(data).toEqual([]);
      expect(await search(u, word)).toEqual([]);
      expect(await search(u, "nichtvorhanden", vector)).toEqual([]);
    }
  });

  it("only people who may see the decision are notified, and older notifications are hidden", async () => {
    const notified = async (u: TestUser) =>
      (await u.client.from("notifications").select("title").eq("kind", "decision").eq("ref_id", decisionId)).data ?? [];
    const { data: sent } = await admin.from("notifications").select("user_id").eq("kind", "decision").eq("ref_id", decisionId);
    expect(sent).toEqual([{ user_id: tom.userId }]);
    expect(await notified(tom)).toHaveLength(1);

    const { error } = await admin.from("notifications").insert({
      user_id: lars.userId,
      team_id: teamId,
      kind: "decision",
      title: `Neuer Beschluss: ${word}`,
      link: `/app/runden/${roundId}`,
      ref_id: decisionId,
    });
    expect(error).toBeNull();
    expect(await notified(lars)).toEqual([]);
  });

  it("a follow-up round shows the earlier step, but not its decision", async () => {
    const next = await startExchange(starter, teamId, ["Wie geht es weiter?"], { parentRoundId: roundId });
    const { data } = await lars.client.rpc("round_steps_before", { p_round_id: next.roundId });
    expect(data).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain(word);
  });

  it("the decision of a round with only questions for everyone still reaches the whole team", async () => {
    const open = await startExchange(starter, teamId, ["Alle einverstanden?"]);
    await close(starter, open.roundId);
    const { data, error } = await decide(owner, open.roundId, "Gilt für alle");
    expect(error).toBeNull();
    for (const u of [owner, starter, tom, lars]) expect(await decisionsOf(u, open.roundId)).toHaveLength(1);
    expect((await lars.client.rpc("decision_read_count", { p_decision_id: data!.id })).data).toEqual([
      { read_count: 1, member_count: 4 },
    ]);
  });

  it("stays hidden after the account of the only target was deleted", async () => {
    const gone = await signUp("v-gone");
    await admin.from("organization_members").insert({ organization_id: orgId, user_id: gone.userId, role: "member" });
    await owner.client.rpc("add_team_member", { p_team_id: teamId, p_user_id: gone.userId });
    const round = await startExchange(starter, teamId, ["Für alle?", { body: "Nur für dich?", targets: [gone.userId] }]);
    await close(starter, round.roundId);
    expect((await decide(starter, round.roundId)).error).toBeNull();
    expect((await admin.auth.admin.deleteUser(gone.userId)).error).toBeNull();

    const { data: left } = await admin.from("round_question_targets").select("user_id").eq("question_id", round.questionIds[1]);
    expect(left).toEqual([]);
    expect(await decisionsOf(lars, round.roundId)).toEqual([]);
    const { data: items } = await lars.client.from("knowledge_items").select("id").eq("round_id", round.roundId);
    expect(items).toEqual([]);
    const { data: questions } = await lars.client.from("round_questions").select("id").eq("round_id", round.roundId);
    expect(questions).toEqual([{ id: round.questionIds[0] }]);
    expect(await decisionsOf(starter, round.roundId)).toHaveLength(1);
  });
});
