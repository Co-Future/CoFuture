import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, fakeClient, jsonRequest, params, TEAM, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));

import { POST as postFeedback } from "@/app/api/teams/[teamId]/feedback/route";
import { POST as postReply } from "@/app/api/feedback/[threadId]/replies/route";
import { DELETE as deleteThread, PATCH as patchThread } from "@/app/api/feedback/[threadId]/route";

const THREAD = "99999999-9999-4999-8999-999999999999";

function setClient(client: FakeClient) {
  state.client = client;
  return client;
}
async function errorCode(res: Response) {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

beforeEach(() => vi.clearAllMocks());

describe("POST /api/teams/{teamId}/feedback", () => {
  const send = (body: unknown, teamId = TEAM) => postFeedback(jsonRequest(body), params({ teamId }));

  it("answers 404 for a team id that is not a uuid, without touching the database", async () => {
    const client = setClient(fakeClient());
    expect((await send({ body: "Wann kommt das Tool?" }, "x")).status).toBe(404);
    expect(client.queries).toHaveLength(0);
  });

  it("asks signed-out visitors to sign in", async () => {
    setClient(fakeClient({ userId: null }));
    expect((await send({ body: "Wann kommt das Tool?" })).status).toBe(401);
  });

  it("rejects a text that is too short", async () => {
    const client = setClient(fakeClient());
    const res = await send({ body: "ok" });
    expect(res.status).toBe(400);
    expect(client.queries).toHaveLength(0);
  });

  it("creates a named question by default and passes anonymity through", async () => {
    const client = setClient(fakeClient({ rpc: { create_feedback: [{ data: THREAD }, { data: THREAD }] } }));
    const res = await send({ body: "  Wann kommt das Tool? " });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: THREAD });
    expect(argsOf(client, "rpc:create_feedback", "rpc")).toEqual([
      { p_team_id: TEAM, p_body: "Wann kommt das Tool?", p_kind: "question", p_anonymous: false },
    ]);

    await send({ body: "Die Kaffeemaschine ist kaputt.", kind: "hint", anonymous: true });
    const second = client.queries.filter((q) => q.table === "rpc:create_feedback").at(1);
    expect(second?.calls.at(0)?.args).toEqual([
      { p_team_id: TEAM, p_body: "Die Kaffeemaschine ist kaputt.", p_kind: "hint", p_anonymous: true },
    ]);
  });

  it("answers 403 for guests and people outside the team", async () => {
    setClient(fakeClient({ rpc: { create_feedback: [{ error: { code: "42501" } }] } }));
    const res = await send({ body: "Wann kommt das Tool?" });
    expect(res.status).toBe(403);
    expect(await errorCode(res)).toBe("forbidden");
  });
});

describe("POST /api/feedback/{threadId}/replies", () => {
  const reply = (body: unknown) => postReply(jsonRequest(body), params({ threadId: THREAD }));

  it("saves a reply", async () => {
    setClient(fakeClient({ rpc: { reply_feedback: [{ data: "r1" }] } }));
    const res = await reply({ body: "Im Januar." });
    expect(res.status).toBe(201);
  });

  it("maps a missing thread to 404 and guests to 403", async () => {
    setClient(fakeClient({ rpc: { reply_feedback: [{ error: { code: "P0002" } }] } }));
    expect((await reply({ body: "Hallo" })).status).toBe(404);
    setClient(fakeClient({ rpc: { reply_feedback: [{ error: { code: "42501" } }] } }));
    expect((await reply({ body: "Hallo" })).status).toBe(403);
  });
});

describe("PATCH and DELETE /api/feedback/{threadId}", () => {
  it("only accepts open or answered as status", async () => {
    const client = setClient(fakeClient());
    const res = await patchThread(jsonRequest({ status: "closed" }, { method: "PATCH" }), params({ threadId: THREAD }));
    expect(res.status).toBe(400);
    expect(client.queries).toHaveLength(0);
  });

  it("sets the status and maps a refusal to 403", async () => {
    setClient(fakeClient({ rpc: { set_feedback_status: [{ data: null }] } }));
    expect((await patchThread(jsonRequest({ status: "answered" }, { method: "PATCH" }), params({ threadId: THREAD }))).status).toBe(200);
    setClient(fakeClient({ rpc: { set_feedback_status: [{ error: { code: "42501" } }] } }));
    expect((await patchThread(jsonRequest({ status: "open" }, { method: "PATCH" }), params({ threadId: THREAD }))).status).toBe(403);
  });

  it("deletes, or answers 409 when someone already replied", async () => {
    setClient(fakeClient({ rpc: { delete_feedback: [{ data: null }] } }));
    expect((await deleteThread(new Request("http://localhost", { method: "DELETE" }), params({ threadId: THREAD }))).status).toBe(204);
    setClient(fakeClient({ rpc: { delete_feedback: [{ error: { code: "P0001", hint: "has_replies" } }] } }));
    const res = await deleteThread(new Request("http://localhost", { method: "DELETE" }), params({ threadId: THREAD }));
    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe("has_replies");
  });
});
