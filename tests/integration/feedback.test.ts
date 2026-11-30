import { beforeAll, describe, expect, it } from "vitest";
import { setUpTeam, signUp, testRun as run, type TestUser } from "./helpers";

/** Rückkanal (step 9a) against staging: visibility, anonymity, replies, status, deletion. */
describe("feedback", () => {
  let owner: TestUser; // organization owner and team lead
  let asker: TestUser;
  let member: TestUser;
  let guest: TestUser;
  let outsider: TestUser;
  let teamId: string;

  const ask = (by: TestUser, anonymous = false, body = `Wann kommt das neue Tool ${run}?`) =>
    by.client.rpc("create_feedback", { p_team_id: teamId, p_body: body, p_kind: "question", p_anonymous: anonymous });

  beforeAll(async () => {
    [owner, asker, member, guest, outsider] = await Promise.all([
      signUp("f-owner"),
      signUp("f-asker"),
      signUp("f-member"),
      signUp("f-guest"),
      signUp("f-out"),
    ]);
    ({ teamId } = await setUpTeam(owner, [{ user: asker }, { user: member }, { user: guest, role: "guest" }], "Rueckkanal"));
  });

  it("shows a named thread with its author to the whole team, not to outsiders", async () => {
    const created = await ask(asker);
    expect(created.error).toBeNull();
    const id = created.data!;

    const seen = await member.client.from("feedback_threads").select("author_id, status, kind").eq("id", id).single();
    expect(seen.data).toEqual({ author_id: asker.userId, status: "open", kind: "question" });
    const byGuest = await guest.client.from("feedback_threads").select("id").eq("id", id);
    expect(byGuest.data).toHaveLength(1);
    const byOutsider = await outsider.client.from("feedback_threads").select("id").eq("id", id);
    expect(byOutsider.data).toHaveLength(0);
  });

  it("hides the author of an anonymous thread from everyone, the organization owner included", async () => {
    const id = (await ask(asker, true)).data!;
    for (const viewer of [owner, member, asker]) {
      const row = await viewer.client.from("feedback_threads").select("author_id").eq("id", id).single();
      expect(row.data?.author_id).toBeNull();
    }
    const ownRow = await asker.client.from("feedback_owners").select("user_id").eq("thread_id", id);
    expect(ownRow.data).toEqual([{ user_id: asker.userId }]);
    for (const viewer of [owner, member]) {
      const rows = await viewer.client.from("feedback_owners").select("user_id").eq("thread_id", id);
      expect(rows.data).toHaveLength(0);
    }
  });

  it("lets only team members write, no guests, no direct inserts", async () => {
    expect((await ask(guest)).error?.code).toBe("42501");
    expect((await ask(outsider)).error?.code).toBe("42501");
    const direct = await member.client.from("feedback_threads").insert({ team_id: teamId, body: "Direkt eingefügt" });
    expect(direct.error).not.toBeNull();
  });

  it("lets anyone in the team reply, with their name, but not guests", async () => {
    const id = (await ask(asker, true)).data!;
    const reply = await member.client.rpc("reply_feedback", { p_thread_id: id, p_body: "Im Januar, sagt die Planung." });
    expect(reply.error).toBeNull();
    const row = await asker.client.from("feedback_replies").select("author_id, body").eq("thread_id", id).single();
    expect(row.data).toEqual({ author_id: member.userId, body: "Im Januar, sagt die Planung." });

    expect((await guest.client.rpc("reply_feedback", { p_thread_id: id, p_body: "Gast" })).error?.code).toBe("42501");
    expect((await outsider.client.rpc("reply_feedback", { p_thread_id: id, p_body: "Fremd" })).error?.code).toBe("P0002");
  });

  it("lets the author or the lead set the status, nobody else", async () => {
    const id = (await ask(asker, true)).data!;
    const status = (by: TestUser, s: "open" | "answered") =>
      by.client.rpc("set_feedback_status", { p_thread_id: id, p_status: s });

    expect((await status(member, "answered")).error?.code).toBe("42501");
    expect((await status(asker, "answered")).error).toBeNull();
    const row = await member.client.from("feedback_threads").select("status, answered_at").eq("id", id).single();
    expect(row.data?.status).toBe("answered");
    expect(row.data?.answered_at).not.toBeNull();

    expect((await status(owner, "open")).error).toBeNull();
    const reopened = await member.client.from("feedback_threads").select("status, answered_at").eq("id", id).single();
    expect(reopened.data).toEqual({ status: "open", answered_at: null });
  });

  it("lets the author delete until someone replies, the organization owner always", async () => {
    const lonely = (await ask(asker, true)).data!;
    expect((await member.client.rpc("delete_feedback", { p_thread_id: lonely })).error?.code).toBe("42501");
    expect((await asker.client.rpc("delete_feedback", { p_thread_id: lonely })).error).toBeNull();

    const answered = (await ask(asker)).data!;
    await member.client.rpc("reply_feedback", { p_thread_id: answered, p_body: "Schon erledigt." });
    const blocked = await asker.client.rpc("delete_feedback", { p_thread_id: answered });
    expect(blocked.error?.hint).toBe("has_replies");
    expect((await owner.client.rpc("delete_feedback", { p_thread_id: answered })).error).toBeNull();
    const gone = await member.client.from("feedback_threads").select("id").eq("id", answered);
    expect(gone.data).toHaveLength(0);
  });

  it("lets only the lead write briefings, questions can refer to them", async () => {
    const byMember = await member.client.rpc("create_briefing", { p_team_id: teamId, p_title: "Neue Schichtpläne", p_body: "Ab Januar gilt …" });
    expect(byMember.error?.code).toBe("42501");
    const briefing = await owner.client.rpc("create_briefing", { p_team_id: teamId, p_title: "Neue Schichtpläne", p_body: "Ab Januar gilt der neue Plan." });
    expect(briefing.error).toBeNull();
    const seen = await guest.client.from("feedback_briefings").select("title").eq("id", briefing.data!).single();
    expect(seen.data?.title).toBe("Neue Schichtpläne");
    expect((await outsider.client.from("feedback_briefings").select("id").eq("id", briefing.data!)).data).toHaveLength(0);

    const question = await asker.client.rpc("create_feedback", {
      p_team_id: teamId,
      p_body: "Gilt das auch für Teilzeit?",
      p_anonymous: true,
      p_briefing_id: briefing.data!,
    });
    expect(question.error).toBeNull();
    const row = await member.client.from("feedback_threads").select("briefing_id, author_id").eq("id", question.data!).single();
    expect(row.data).toEqual({ briefing_id: briefing.data, author_id: null });

    expect((await member.client.rpc("delete_briefing", { p_briefing_id: briefing.data! })).error?.code).toBe("42501");
    expect((await owner.client.rpc("delete_briefing", { p_briefing_id: briefing.data! })).error).toBeNull();
    const kept = await member.client.from("feedback_threads").select("briefing_id").eq("id", question.data!).single();
    expect(kept.data?.briefing_id).toBeNull();
  });

  it("refuses a briefing of another team", async () => {
    const other = await setUpTeam(outsider, [], "Anderes Team");
    const foreign = await outsider.client.rpc("create_briefing", { p_team_id: other.teamId, p_title: "Fremd", p_body: "Fremdes Briefing" });
    const res = await asker.client.rpc("create_feedback", { p_team_id: teamId, p_body: "Und jetzt?", p_briefing_id: foreign.data! });
    expect(res.error?.hint).toBe("invalid_briefing");
  });

  it("stores one bundle per team for everyone, only with threads of the team, not by guests", async () => {
    const a = (await ask(asker, false, "Warum wurde das Budget gekürzt?")).data!;
    const b = (await ask(member, true, "Gibt es noch Geld für Schulungen?")).data!;
    const save = (by: TestUser, ids: string[]) =>
      by.client.rpc("save_feedback_bundle", {
        p_team_id: teamId,
        p_groups: [{ title: "Budget für Weiterbildung", summary: "Zwei Fragen nach Geld.", thread_ids: ids }] as never,
        p_thread_count: 2,
        p_provider: "test",
        p_model: "test",
        p_prompt_version: "feedback-bundle-v1",
      });
    expect((await save(guest, [a, b])).error?.code).toBe("42501");
    expect((await save(member, [a, "00000000-0000-4000-8000-000000000000"])).error?.hint).toBe("invalid_groups");
    expect((await save(member, [a, b])).error).toBeNull();
    expect((await save(asker, [b, a])).error).toBeNull();

    const rows = await guest.client.from("feedback_bundles").select("groups, thread_count").eq("team_id", teamId);
    expect(rows.data).toHaveLength(1);
    expect((rows.data![0].groups as { thread_ids: string[] }[])[0].thread_ids).toEqual([b, a]);
    expect((await outsider.client.from("feedback_bundles").select("team_id").eq("team_id", teamId)).data).toHaveLength(0);
    expect((await member.client.from("feedback_bundles").insert({ team_id: teamId })).error).not.toBeNull();
  });

  it("puts answered threads into the knowledge store, without names, visible to the team only", async () => {
    const id = (await ask(asker, true, `Zählen Online-Kurse ${run} auch als Weiterbildung?`)).data!;
    const item = (by: TestUser) => by.client.from("knowledge_items").select("kind, title, question, content").eq("feedback_thread_id", id);

    await owner.client.rpc("reply_feedback", { p_thread_id: id, p_body: "Ja, bis zu zwei im Jahr." });
    expect((await item(member)).data).toHaveLength(0); // still open

    expect((await asker.client.rpc("set_feedback_status", { p_thread_id: id, p_status: "answered" })).error).toBeNull();
    const rows = (await item(member)).data!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "feedback", question: "Frage im Rückkanal" });
    expect(rows[0].content).toContain("- Leitung: Ja, bis zu zwei im Jahr.");
    expect(rows[0].content).not.toContain("Test f-owner");
    expect((await item(guest)).data).toHaveLength(1);
    expect((await item(outsider)).data).toHaveLength(0);

    await member.client.rpc("reply_feedback", { p_thread_id: id, p_body: "Gilt auch für Sprachkurse." });
    expect((await item(member)).data![0].content).toContain("- Gilt auch für Sprachkurse.");

    await owner.client.rpc("set_feedback_status", { p_thread_id: id, p_status: "open" });
    expect((await item(member)).data).toHaveLength(0);
  });
});
