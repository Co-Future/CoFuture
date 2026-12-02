import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/types";
import { env, setUpTeam, signUp, type TestUser } from "./helpers";

/** Statusrunde: a recurring exchange with names, started by the lead and repeated by pg_cron. */
describe("status rounds", () => {
  let lead: TestUser;
  let member: TestUser;
  let guest: TestUser;
  let teamId: string;
  const admin = () =>
    createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  beforeAll(async () => {
    [lead, member, guest] = await Promise.all([signUp("st-lead"), signUp("st-member"), signUp("st-guest")]);
    ({ teamId } = await setUpTeam(lead, [{ user: member }, { user: guest, role: "guest" }], "Status"));
  });

  const settings = (by: TestUser, extra: Partial<{ active: boolean; start: boolean; weekday: number }> = {}) =>
    by.client.rpc("set_status_check", {
      p_team_id: teamId,
      p_questions: ["Was lief?", "  ", "Was blockiert?"],
      p_weekday: extra.weekday ?? 1,
      p_start_time: "09:00",
      p_duration_hours: 8,
      p_active: extra.active ?? true,
      p_start_now: extra.start ?? false,
    });
  const statusRounds = async () =>
    (
      await lead.client
        .from("rounds")
        .select("id, status, form, is_anonymous, asked_count, round_questions(body)")
        .eq("team_id", teamId)
        .eq("is_status_round", true)
        .order("created_at")
    ).data!;

  it("only the lead sets it up; the next start is the weekday at 09:00 Uhr Berlin time", async () => {
    expect((await settings(member)).error?.code).toBe("42501");
    const { data, error } = await settings(lead);
    expect(error).toBeNull();
    expect(data!.questions).toEqual(["Was lief?", "Was blockiert?"]);
    const next = new Date(data!.next_run_at!);
    expect(next.getTime()).toBeGreaterThan(Date.now());
    const berlin = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(next);
    expect(berlin).toBe("Montag, 09:00");
    expect(await statusRounds()).toEqual([]);
  });

  it("start now: an exchange with names to everyone except guests, one at a time", async () => {
    await settings(lead, { start: true });
    const rounds = await statusRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ form: "exchange", is_anonymous: false, status: "open", asked_count: 2 });
    expect(rounds[0].round_questions.map((q) => q.body).sort()).toEqual(["Was blockiert?", "Was lief?"]);
    await settings(lead, { start: true });
    expect(await statusRounds()).toHaveLength(1);
  });

  it("pg_cron starts the next one when due and the flag stays fixed", async () => {
    const [first] = await statusRounds();
    await lead.client.from("rounds").update({ is_status_round: false }).eq("id", first.id);
    await lead.client.from("rounds").update({ status: "closed" }).eq("id", first.id);
    const db = admin();
    await db.from("status_checks").update({ next_run_at: new Date(Date.now() - 60_000).toISOString() }).eq("team_id", teamId);
    await db.rpc("run_status_checks");
    const rounds = await statusRounds();
    expect(rounds.map((r) => r.status)).toEqual(["closed", "open"]);
  });

  it("everyone in the team sees the settings, nobody writes them directly", async () => {
    expect((await member.client.from("status_checks").select("weekday").eq("team_id", teamId)).data).toEqual([{ weekday: 1 }]);
    await member.client.from("status_checks").update({ active: false }).eq("team_id", teamId);
    expect((await lead.client.from("status_checks").select("active").eq("team_id", teamId).single()).data?.active).toBe(true);
  });

  it("switching it off clears the next start", async () => {
    const { data } = await settings(lead, { active: false });
    expect(data).toMatchObject({ active: false, next_run_at: null });
  });
});
