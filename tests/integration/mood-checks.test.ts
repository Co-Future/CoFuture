import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/types";
import { env, setUpTeam, signUp, type TestUser } from "./helpers";

/** Stimmungsbild: an anonymous scale poll per team, started by the lead and repeated by pg_cron. */
describe("mood checks", () => {
  let lead: TestUser;
  let members: TestUser[];
  let guest: TestUser;
  let teamId: string;
  const admin = () =>
    createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  beforeAll(async () => {
    [lead, guest, ...members] = await Promise.all([
      signUp("mood-lead"),
      signUp("mood-guest"),
      ...["a", "b", "c", "d", "e"].map((n) => signUp(`mood-${n}`)),
    ]);
    ({ teamId } = await setUpTeam(lead, [...members.map((user) => ({ user })), { user: guest, role: "guest" }], "Stimmung"));
  });

  const settings = (by: TestUser, active = true, team = teamId) =>
    by.client.rpc("set_mood_check", {
      p_team_id: team,
      p_question: "Wie geht es dir gerade?",
      p_cadence: "weekly",
      p_duration_days: 3,
      p_active: active,
    });
  const moodRounds = async () =>
    (
      await lead.client
        .from("rounds")
        .select("id, status, form, is_anonymous, is_mood_check, asked_count, deadline, round_questions(answer_type)")
        .eq("team_id", teamId)
        .eq("is_mood_check", true)
        .order("created_at")
    ).data!;

  it("only the lead sets it up; switching it on starts an anonymous scale poll right away", async () => {
    expect((await settings(members[0])).error?.code).toBe("42501");
    const { data, error } = await settings(lead);
    expect(error).toBeNull();
    expect(data).toMatchObject({ active: true, cadence: "weekly", paused_reason: null });
    const rounds = await moodRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ form: "poll", is_anonymous: true, status: "open", asked_count: 6 });
    expect(rounds[0].round_questions).toEqual([{ answer_type: "scale" }]);
    const days = (Date.parse(rounds[0].deadline!) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.9);
    // Everyone in the team sees the same settings, nobody writes them directly.
    expect((await members[1].client.from("mood_checks").select("question").eq("team_id", teamId)).data).toEqual([
      { question: "Wie geht es dir gerade?" },
    ]);
    await members[1].client.from("mood_checks").update({ active: false }).eq("team_id", teamId);
    expect((await lead.client.from("mood_checks").select("active").eq("team_id", teamId).single()).data?.active).toBe(true);
  });

  it("saving again starts nothing new; pg_cron starts the next one only after the open one closed", async () => {
    await settings(lead);
    expect(await moodRounds()).toHaveLength(1);
    const db = admin();
    await db.from("mood_checks").update({ next_run_at: new Date(Date.now() - 60_000).toISOString() }).eq("team_id", teamId);
    await db.rpc("run_mood_checks");
    expect(await moodRounds()).toHaveLength(1);
    const [first] = await moodRounds();
    await lead.client.from("rounds").update({ status: "closed" }).eq("id", first.id);
    await db.from("mood_checks").update({ next_run_at: new Date(Date.now() - 60_000).toISOString() }).eq("team_id", teamId);
    await db.rpc("run_mood_checks");
    const rounds = await moodRounds();
    expect(rounds.map((r) => r.status)).toEqual(["closed", "open"]);
  });

  it("the flag cannot be set or changed by hand", async () => {
    const [, open] = await moodRounds();
    await lead.client.from("rounds").update({ is_mood_check: false }).eq("id", open.id);
    expect((await moodRounds()).some((r) => r.id === open.id)).toBe(true);
  });

  it("pauses with a reason when the team is too small", async () => {
    const small = await setUpTeam(lead, [{ user: members[0] }], "Klein");
    const { data } = await settings(lead, true, small.teamId);
    expect(data).toMatchObject({ active: false, paused_reason: "too_few" });
    const { data: rounds } = await lead.client.from("rounds").select("id").eq("team_id", small.teamId);
    expect(rounds).toEqual([]);
  });

  it("switching it off stops the schedule", async () => {
    const { data } = await settings(lead, false);
    expect(data).toMatchObject({ active: false, next_run_at: null });
  });
});
