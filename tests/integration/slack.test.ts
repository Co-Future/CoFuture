import { beforeAll, describe, expect, it, vi } from "vitest";
import { signSlackBody } from "@/lib/integrations/slack";
import { setUpTeam, signUp, type TestUser } from "./helpers";

// after() needs a Next request scope; here the callback runs right away and is awaited below.
const pending: Promise<unknown>[] = [];
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (fn: () => Promise<unknown>) => pending.push(fn()),
}));

const SECRET = "integration-test-signing-secret";
process.env.SLACK_SIGNING_SECRET = SECRET;
const { POST } = await import("@/app/api/integrations/slack/events/route");

const workspace = "TTEST" + Math.random().toString(36).slice(2, 8).toUpperCase();
const channelSlack = "CTEST" + Math.random().toString(36).slice(2, 8).toUpperCase();

function slackRequest(payload: object, options: { secret?: string; age?: number } = {}) {
  const body = JSON.stringify(payload);
  const ts = Math.floor(Date.now() / 1000) - (options.age ?? 0);
  return new Request("http://localhost/api/integrations/slack/events", {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "x-slack-request-timestamp": String(ts),
      "x-slack-signature": signSlackBody(body, options.secret ?? SECRET, ts),
    },
  });
}

const message = (user: string, text: string, ts: string, channel = channelSlack) => ({
  type: "event_callback",
  team_id: workspace,
  event: { type: "message", channel, user, text, ts },
});

/** Anbindung an Slack (ADR 015): approval rights, signed events, pseudonyms, structuring and review. */
describe("slack", () => {
  let lead: TestUser;
  let member: TestUser;
  let guest: TestUser;
  let teamId: string;
  let channelId: string;

  beforeAll(async () => {
    [lead, member, guest] = await Promise.all([signUp("sl-lead"), signUp("sl-member"), signUp("sl-guest")]);
    ({ teamId } = await setUpTeam(lead, [{ user: member }, { user: guest, role: "guest" }], "Slack"));
  });

  it("only the team lead approves a channel", async () => {
    const args = { p_team_id: teamId, p_workspace_id: workspace, p_channel_id: channelSlack, p_name: "#projekt" };
    expect((await member.client.rpc("approve_chat_channel", args)).error?.code).toBe("42501");
    const { data, error } = await lead.client.rpc("approve_chat_channel", args);
    expect(error).toBeNull();
    channelId = data!;
    expect((await guest.client.from("chat_channels").select("name").eq("id", channelId)).data).toEqual([{ name: "#projekt" }]);
  });

  it("rejects wrong signatures and old requests, answers the URL check", async () => {
    expect((await POST(slackRequest(message("U1", "x", "1.1"), { secret: "falsch-falsch-falsch" }))).status).toBe(401);
    expect((await POST(slackRequest(message("U1", "x", "1.1"), { age: 600 }))).status).toBe(401);
    const check = await POST(slackRequest({ type: "url_verification", challenge: "abc123" }));
    expect(await check.json()).toEqual({ challenge: "abc123" });
  });

  it("stores messages of approved channels with pseudonyms and proposes findings", async () => {
    const base = Math.floor(Date.now() / 1000);
    expect((await POST(slackRequest(message("UANNA", "Wir nehmen für das Release Variante B, das ist entschieden.", `${base}.000100`)))).status).toBe(200);
    expect((await POST(slackRequest(message("UBEN", "Ich übernehme die Testplanung bis Freitag.", `${base + 1}.000200`)))).status).toBe(200);
    expect((await POST(slackRequest(message("UANNA", "Danke!", `${base + 2}.000300`)))).status).toBe(200);
    // Same ts again (Slack retry without header): stored once.
    await POST(slackRequest(message("UANNA", "Danke!", `${base + 2}.000300`)));
    // Not approved channel: nothing stored.
    await POST(slackRequest(message("UANNA", "Geheim", `${base}.000400`, "COTHER12345")));
    await Promise.allSettled(pending);

    const { data: msgs } = await member.client.from("chat_messages").select("author_label, body").eq("channel_id", channelId).order("posted_at");
    expect(msgs).toEqual([
      { author_label: "Person 1", body: "Wir nehmen für das Release Variante B, das ist entschieden." },
      { author_label: "Person 2", body: "Ich übernehme die Testplanung bis Freitag." },
      { author_label: "Person 1", body: "Danke!" },
    ]);

    const { data: findings } = await member.client.from("chat_findings").select("id, kind, owner, status, source_ts").eq("channel_id", channelId);
    expect(findings!.length).toBeGreaterThan(0);
    expect(findings!.every((f) => f.status === "proposed" && f.source_ts.length > 0)).toBe(true);
    expect(findings!.some((f) => f.kind === "decision")).toBe(true);
  }, 120_000);

  it("guests read but do not review; members confirm", async () => {
    const { data: findings } = await member.client.from("chat_findings").select("id").eq("channel_id", channelId).limit(1);
    const id = findings![0].id;
    expect((await guest.client.rpc("review_chat_finding", { p_finding_id: id, p_status: "confirmed" })).error?.code).toBe("42501");
    expect((await member.client.rpc("review_chat_finding", { p_finding_id: id, p_status: "confirmed" })).error).toBeNull();
    expect((await guest.client.from("chat_findings").select("status").eq("id", id)).data).toEqual([{ status: "confirmed" }]);
  });

  it("paused channels store nothing; outsiders see nothing", async () => {
    expect((await member.client.rpc("set_chat_channel_active", { p_channel_id: channelId, p_active: false })).error?.code).toBe("42501");
    expect((await lead.client.rpc("set_chat_channel_active", { p_channel_id: channelId, p_active: false })).error).toBeNull();
    const ts = `${Math.floor(Date.now() / 1000) + 10}.000500`;
    await POST(slackRequest(message("UANNA", "Nach der Pause", ts)));
    expect((await member.client.from("chat_messages").select("id").eq("external_ts", ts)).data).toEqual([]);

    const outsider = await signUp("sl-out");
    expect((await outsider.client.from("chat_channels").select("id").eq("id", channelId)).data).toEqual([]);
    expect((await outsider.client.from("chat_findings").select("id").eq("channel_id", channelId)).data).toEqual([]);
    expect((await outsider.client.from("chat_messages").select("id").eq("channel_id", channelId)).data).toEqual([]);
  });
});
