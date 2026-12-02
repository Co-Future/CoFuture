import { describe, expect, it, vi } from "vitest";
import { finalizeStatusReport } from "@/lib/ai/status-report";
import { scheduleText } from "@/lib/status";
import { statusCheckSchema } from "@/lib/validation/status";
import { argsOf, fakeClient, jsonRequest, params, TEAM, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));

import { PUT } from "@/app/api/teams/[teamId]/status-check/route";

const setClient = (client: FakeClient) => ((state.client = client), client);
const valid = { questions: ["Was lief?", "Was blockiert?"], weekday: 1, time: "09:00", durationHours: 8, active: true };

describe("Statusrunde", () => {
  it("keeps only points with valid sources and drops unknown owners", () => {
    const report = finalizeStatusReport(
      {
        progress: [{ text: "Angebot verschickt (A01)", source_ids: ["a01"] }, { text: "Erfunden", source_ids: ["A09"] }],
        blockers: [{ text: "Freigabe fehlt", source_ids: ["A02"] }],
        tasks: [
          { text: "Kunde anrufen", owner: "A02", due: "bis Freitag", source_ids: ["A02"] },
          { text: "Ohne Quelle", owner: "", due: "", source_ids: [] },
          { text: "Fremde Person", owner: "A77", due: "", source_ids: ["A01"] },
        ],
      },
      ["A01", "A02"],
    );
    expect(report.progress).toEqual([{ text: "Angebot verschickt", source_ids: ["A01"] }]);
    expect(report.blockers).toHaveLength(1);
    expect(report.tasks).toEqual([
      { text: "Kunde anrufen", owner: "A02", due: "bis Freitag", source_ids: ["A02"] },
      { text: "Fremde Person", owner: null, due: null, source_ids: ["A01"] },
    ]);
  });

  it("validates the schedule", () => {
    expect(statusCheckSchema.safeParse(valid).success).toBe(true);
    expect(statusCheckSchema.safeParse({ ...valid, time: "9 Uhr" }).success).toBe(false);
    expect(statusCheckSchema.safeParse({ ...valid, questions: [] }).success).toBe(false);
    expect(scheduleText(1, "09:00:00")).toBe("jeden Montag um 09:00 Uhr");
  });

  it("saves through set_status_check", async () => {
    const client = setClient(fakeClient({ rpc: { set_status_check: [{ data: { active: true, next_run_at: "2026-12-07T08:00:00Z", paused_reason: null } }] } }));
    const res = await PUT(jsonRequest({ ...valid, startNow: true }, { method: "PUT" }), params({ teamId: TEAM }));
    expect(res.status).toBe(200);
    expect(argsOf(client, "rpc:set_status_check", "rpc")![0]).toMatchObject({ p_weekday: 1, p_start_time: "09:00", p_start_now: true });
  });

  it("only the lead sets it up", async () => {
    setClient(fakeClient({ rpc: { set_status_check: [{ error: { code: "42501" } }] } }));
    expect((await PUT(jsonRequest(valid, { method: "PUT" }), params({ teamId: TEAM }))).status).toBe(403);
  });
});
