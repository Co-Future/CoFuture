import { describe, expect, it, vi } from "vitest";
import { formatAverage, moodAverage } from "@/lib/mood";
import { moodCheckSchema } from "@/lib/validation/mood";
import { argsOf, fakeClient, jsonRequest, params, TEAM, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));

import { PUT } from "@/app/api/teams/[teamId]/mood-check/route";

const setClient = (client: FakeClient) => ((state.client = client), client);
const valid = { question: "Wie geht es dir?", cadence: "weekly", durationDays: 3, active: true };
const put = (body: unknown) => PUT(jsonRequest(body, { method: "PUT" }), params({ teamId: TEAM }));

describe("Stimmungsbild", () => {
  it("averages the scale and keeps hidden results empty", () => {
    expect(moodAverage([0, 1, 2, 1, 1])).toBe(3.4);
    expect(moodAverage(null)).toBeNull();
    expect(moodAverage([0, 0, 0, 0, 0])).toBeNull();
    expect(formatAverage(3.4)).toBe("3,4");
  });

  it("closes before the next one starts", () => {
    expect(moodCheckSchema.safeParse(valid).success).toBe(true);
    expect(moodCheckSchema.safeParse({ ...valid, durationDays: 7 }).success).toBe(false);
    expect(moodCheckSchema.safeParse({ ...valid, cadence: "monthly", durationDays: 7 }).success).toBe(true);
    expect(moodCheckSchema.safeParse({ ...valid, question: "?" }).success).toBe(false);
  });

  it("saves through set_mood_check and reports a pause", async () => {
    const client = setClient(
      fakeClient({ rpc: { set_mood_check: [{ data: { active: false, next_run_at: null, paused_reason: "too_few" } }] } }),
    );
    const res = await put(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ active: false, nextRunAt: null, pausedReason: "too_few" });
    expect(argsOf(client, "rpc:set_mood_check", "rpc")![0]).toMatchObject({
      p_team_id: TEAM, p_cadence: "weekly", p_duration_days: 3, p_active: true,
    });
  });

  it("only the lead sets it up", async () => {
    setClient(fakeClient({ rpc: { set_mood_check: [{ error: { code: "42501" } }] } }));
    expect((await put(valid)).status).toBe(403);
  });
});
