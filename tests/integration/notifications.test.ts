import { beforeAll, describe, expect, it } from "vitest";
import { createAdminClient } from "@/lib/db/admin";
import { setUpTeam, signUp, testRun as run, type TestUser } from "./helpers";

/** Notifications against staging: who gets what, only your own, read state, no duplicates. */
describe("notifications", () => {
  let lead: TestUser; // organization owner and team lead
  let max: TestUser;
  let ida: TestUser;
  let outsider: TestUser;
  let teamId: string;

  const mine = async (u: TestUser, kind: string) =>
    (await u.client.from("notifications").select("kind, title, body, link, read_at, user_id").eq("kind", kind)).data ?? [];

  beforeAll(async () => {
    [lead, max, ida, outsider] = await Promise.all([signUp("n-lead"), signUp("n-max"), signUp("n-ida"), signUp("n-out")]);
    ({ teamId } = await setUpTeam(lead, [{ user: max }, { user: ida }], "Benachrichtigung"));
  });

  it("tells the people asked about a new round, not the starter, and only who is targeted", async () => {
    const hour = new Date(Date.now() + 3_600_000).toISOString();
    const all = await lead.client.rpc("create_exchange", {
      p_team_id: teamId,
      p_questions: [{ body: `Sollen wir umziehen ${run}?` }] as never,
      p_deadline: hour,
    });
    expect(all.error).toBeNull();
    const forMax = (await mine(max, "round")).filter((n) => n.link === `/app/runden/${all.data}`);
    expect(forMax).toHaveLength(1);
    expect(forMax[0].title).toBe(`Neuer Austausch: Sollen wir umziehen ${run}?`);
    expect(forMax[0].body).toMatch(/^Frist: \d\d\.\d\d\.\d{4}, \d\d:\d\d Uhr$/);
    expect((await mine(lead, "round")).filter((n) => n.link === `/app/runden/${all.data}`)).toHaveLength(0);

    const targeted = await lead.client.rpc("create_exchange", {
      p_team_id: teamId,
      p_questions: [{ body: "Nur für Ida", targets: [ida.userId] }] as never,
    });
    expect((await mine(ida, "round")).some((n) => n.link === `/app/runden/${targeted.data}`)).toBe(true);
    expect((await mine(max, "round")).some((n) => n.link === `/app/runden/${targeted.data}`)).toBe(false);
  });

  it("reminds people who have not answered before the deadline, once", async () => {
    const soon = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const { data: roundId } = await lead.client.rpc("create_exchange", {
      p_team_id: teamId,
      p_questions: [{ body: `Frist bald ${run}` }] as never,
      p_deadline: soon,
    });
    const { data: q } = await max.client.from("round_questions").select("id").eq("round_id", roundId!).single();
    await max.client.rpc("save_answers", { p_round_id: roundId!, p_answers: [{ question_id: q!.id, body: "Ja" }] as never });
    const admin = createAdminClient();
    await admin.rpc("notify_deadlines" as never);
    await admin.rpc("notify_deadlines" as never);
    expect((await mine(ida, "deadline")).filter((n) => n.link === `/app/runden/${roundId}`)).toHaveLength(1);
    expect((await mine(max, "deadline")).filter((n) => n.link === `/app/runden/${roundId}`)).toHaveLength(0);
  });

  it("tells the owner of a Rückkanal thread about replies, also when anonymous, but not about their own", async () => {
    const { data: thread } = await max.client.rpc("create_feedback", { p_team_id: teamId, p_body: `Anonyme Frage ${run}`, p_anonymous: true });
    await max.client.rpc("reply_feedback", { p_thread_id: thread!, p_body: "Nachtrag von mir" });
    await lead.client.rpc("reply_feedback", { p_thread_id: thread!, p_body: "Antwort der Leitung" });
    const replies = (await mine(max, "reply")).filter((n) => n.link.endsWith(`#beitrag-${thread}`));
    expect(replies.map((n) => n.body)).toEqual(["Antwort der Leitung"]);
    expect((await mine(ida, "reply")).filter((n) => n.link.endsWith(`#beitrag-${thread}`))).toHaveLength(0);
  });

  it("tells the team about briefings, not the author, and nobody outside", async () => {
    await lead.client.rpc("create_briefing", { p_team_id: teamId, p_title: `Neue Regeln ${run}`, p_body: "Ab Januar." });
    expect((await mine(max, "briefing")).some((n) => n.title === `Neues Briefing: Neue Regeln ${run}`)).toBe(true);
    expect((await mine(lead, "briefing")).some((n) => n.title === `Neues Briefing: Neue Regeln ${run}`)).toBe(false);
    expect(await mine(outsider, "briefing")).toHaveLength(0);
  });

  it("tells only people with access about summaries and decisions, without the decision text", async () => {
    const admin = createAdminClient();
    const finish = async (questions: { body: string; targets?: string[] }[]) => {
      const started = await lead.client.rpc("create_exchange", { p_team_id: teamId, p_questions: questions as never });
      expect(started.error).toBeNull();
      const roundId = started.data!;
      expect((await lead.client.from("rounds").update({ status: "closed" }).eq("id", roundId)).error).toBeNull();
      const analysis = await admin.from("analyses").upsert(
        {
          round_id: roundId,
          provider: "test",
          model: "test",
          prompt_version: "test",
          response_count: 1,
          covered_count: 1,
          map: { clusters: [], open_questions: [], overview: null },
        },
        { onConflict: "round_id" },
      );
      expect(analysis.error).toBeNull();
      const decided = await lead.client.rpc("decide_round", { p_round_id: roundId, p_body: `Vertraulich ${run}`, p_rationale: "Grund" });
      expect(decided.error).toBeNull();
      return roundId;
    };
    const titles = async (u: TestUser, kind: string, roundId: string) =>
      (await mine(u, kind)).filter((n) => n.link.startsWith(`/app/runden/${roundId}`)).map((n) => n.title);

    const secret = `Nur für Ida ${run}`;
    const targeted = await finish([{ body: secret, targets: [ida.userId] }]);
    expect(await titles(ida, "summary", targeted)).toEqual([`Zusammenfassung ist da: ${secret}`]);
    expect(await titles(ida, "decision", targeted)).toEqual([`Neuer Beschluss: ${secret}`]);
    expect(await titles(max, "summary", targeted)).toEqual([]);
    expect(await titles(max, "decision", targeted)).toEqual([]);
    expect(await titles(lead, "decision", targeted)).toEqual([]);

    const open = `Frage an alle ${run}`;
    const mixed = await finish([{ body: open }, { body: "Nur Ida", targets: [ida.userId] }]);
    expect(await titles(max, "summary", mixed)).toEqual([`Zusammenfassung ist da: ${open}`]);
    // Max sees the round, but not every question: no decision (ADR 014).
    expect(await titles(max, "decision", mixed)).toEqual([]);
    expect(await titles(ida, "decision", mixed)).toEqual([`Neuer Beschluss: ${open}`]);
    // Read as the server, because RLS would hide rows that should not exist at all.
    const stored = await admin.from("notifications").select("user_id, title, body").eq("team_id", teamId).eq("kind", "decision");
    expect(stored.error).toBeNull();
    expect(stored.data!.map((n) => n.user_id)).toEqual([ida.userId, ida.userId]);
    expect(JSON.stringify(stored.data)).not.toContain("Vertraulich");

    const direct = await max.client.rpc("person_can_see_round", { p_user_id: ida.userId, p_round_id: targeted });
    expect(direct.error).not.toBeNull();
  });

  it("shows only your own notifications and lets only you mark them read", async () => {
    const own = await max.client.from("notifications").select("user_id");
    expect(own.data!.every((n) => n.user_id === max.userId)).toBe(true);
    const [first] = (await max.client.from("notifications").select("id").is("read_at", null).limit(1)).data!;
    const byIda = await ida.client.rpc("mark_notifications_read", { p_ids: [first.id] });
    expect(byIda.data).toBe(0);
    expect((await max.client.rpc("mark_notifications_read", { p_ids: [first.id] })).data).toBe(1);
    expect((await max.client.rpc("mark_notifications_read", {})).error).toBeNull();
    expect((await max.client.from("notifications").select("id").is("read_at", null)).data).toHaveLength(0);
    expect((await max.client.from("notifications").insert({ user_id: max.userId, kind: "round", title: "x", link: "/app", ref_id: first.id } as never)).error).not.toBeNull();
  });
});
