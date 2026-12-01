import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, fakeClient, jsonRequest, params, TEAM, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown, after: [] as (() => unknown)[] }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => state.after.push(task) }));
vi.mock("@/lib/jobs/embed", () => ({ runEmbedJobs: vi.fn(async () => ({ processed: 0, done: 0, failed: 0 })) }));
vi.mock("@/lib/ai/budget", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/budget")>("@/lib/ai/budget");
  return { ...actual, takeAiQuota: vi.fn(async () => undefined) };
});
vi.mock("@/lib/ai/feedback-bundle", () => ({
  MAX_BUNDLE_POSTS: 60,
  bundleFeedback: vi.fn(async () => ({
    groups: [{ title: "Budget", summary: "Geld", thread_ids: ["t1", "t2"] }],
    provider: "gemini",
    model: "test",
    promptVersion: "feedback-bundle-v1",
  })),
}));

import { POST as postFeedback } from "@/app/api/teams/[teamId]/feedback/route";
import { POST as postReply } from "@/app/api/feedback/[threadId]/replies/route";
import { DELETE as deleteThread, PATCH as patchThread } from "@/app/api/feedback/[threadId]/route";
import { POST as postBundle } from "@/app/api/teams/[teamId]/feedback/bundle/route";
import { POST as postBriefing } from "@/app/api/teams/[teamId]/briefings/route";
import { DELETE as deleteBriefing } from "@/app/api/briefings/[briefingId]/route";
import { AiRateLimitError, takeAiQuota } from "@/lib/ai/budget";
import { bundleFeedback } from "@/lib/ai/feedback-bundle";

const THREAD = "99999999-9999-4999-8999-999999999999";

function setClient(client: FakeClient) {
  state.client = client;
  return client;
}
async function errorCode(res: Response) {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

beforeEach(() => {
  state.after = [];
  vi.clearAllMocks();
});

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
      { p_team_id: TEAM, p_body: "Wann kommt das Tool?", p_kind: "question", p_anonymous: false, p_briefing_id: undefined },
    ]);

    await send({ body: "Die Kaffeemaschine ist kaputt.", kind: "hint", anonymous: true });
    const second = client.queries.filter((q) => q.table === "rpc:create_feedback").at(1);
    expect(second?.calls.at(0)?.args).toEqual([
      { p_team_id: TEAM, p_body: "Die Kaffeemaschine ist kaputt.", p_kind: "hint", p_anonymous: true, p_briefing_id: undefined },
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

  it("sets the status, starts the embedding job and maps a refusal to 403", async () => {
    setClient(fakeClient({ rpc: { set_feedback_status: [{ data: null }] } }));
    expect((await patchThread(jsonRequest({ status: "answered" }, { method: "PATCH" }), params({ threadId: THREAD }))).status).toBe(200);
    expect(state.after).toHaveLength(1);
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

describe("briefings and bundles", () => {
  it("passes the briefing id and maps a briefing of another team to 400", async () => {
    const BRIEFING = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const client = setClient(fakeClient({ rpc: { create_feedback: [{ error: { code: "P0001", hint: "invalid_briefing" } }] } }));
    const res = await postFeedback(jsonRequest({ body: "Was heißt das für uns?", briefingId: BRIEFING }), params({ teamId: TEAM }));
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_briefing");
    expect((argsOf(client, "rpc:create_feedback", "rpc")?.[0] as { p_briefing_id: string }).p_briefing_id).toBe(BRIEFING);
  });

  it("creates a briefing for leads and refuses members", async () => {
    setClient(fakeClient({ rpc: { create_briefing: [{ data: "b1" }] } }));
    const ok = await postBriefing(jsonRequest({ title: "Neue Schichtpläne", body: "Ab Januar gilt …" }), params({ teamId: TEAM }));
    expect(ok.status).toBe(201);
    setClient(fakeClient({ rpc: { create_briefing: [{ error: { code: "42501" } }] } }));
    const no = await postBriefing(jsonRequest({ title: "Neue Schichtpläne", body: "Ab Januar gilt …" }), params({ teamId: TEAM }));
    expect(no.status).toBe(403);
  });

  it("rejects a briefing without title", async () => {
    const client = setClient(fakeClient());
    const res = await postBriefing(jsonRequest({ title: "", body: "Text" }), params({ teamId: TEAM }));
    expect(res.status).toBe(400);
    expect(client.queries).toHaveLength(0);
  });

  it("deletes a briefing", async () => {
    setClient(fakeClient({ rpc: { delete_briefing: [{ data: null }] } }));
    const res = await deleteBriefing(new Request("http://localhost", { method: "DELETE" }), params({ briefingId: THREAD }));
    expect(res.status).toBe(204);
  });

  it("bundles open threads, stores the result and sends only texts to the model", async () => {
    const threads = [
      { id: "t1", kind: "question", body: "Budget gekürzt?" },
      { id: "t2", kind: "question", body: "Geld für Schulungen?" },
    ];
    const client = setClient(
      fakeClient({
        tables: { teams: [{ data: { id: TEAM } }], feedback_threads: [{ data: threads }] },
        rpc: { is_guest_for_team: [{ data: false }], save_feedback_bundle: [{ data: null }] },
      }),
    );
    const res = await postBundle(new Request("http://localhost", { method: "POST" }), params({ teamId: TEAM }));
    expect(res.status).toBe(200);
    expect(bundleFeedback).toHaveBeenCalledWith([
      { threadId: "t1", kind: "question", body: "Budget gekürzt?" },
      { threadId: "t2", kind: "question", body: "Geld für Schulungen?" },
    ]);
    const saved = argsOf(client, "rpc:save_feedback_bundle", "rpc")?.[0] as { p_groups: unknown; p_thread_count: number };
    expect(saved.p_thread_count).toBe(2);
    expect(saved.p_groups).toEqual([{ title: "Budget", summary: "Geld", thread_ids: ["t1", "t2"] }]);
  });

  it("skips the model with fewer than two open threads and refuses guests", async () => {
    setClient(
      fakeClient({
        tables: { teams: [{ data: { id: TEAM } }], feedback_threads: [{ data: [{ id: "t1", kind: "hint", body: "x" }] }] },
        rpc: { is_guest_for_team: [{ data: false }] },
      }),
    );
    const res = await postBundle(new Request("http://localhost", { method: "POST" }), params({ teamId: TEAM }));
    expect(res.status).toBe(200);
    expect(bundleFeedback).not.toHaveBeenCalled();

    setClient(fakeClient({ tables: { teams: [{ data: { id: TEAM } }] }, rpc: { is_guest_for_team: [{ data: true }] } }));
    const guest = await postBundle(new Request("http://localhost", { method: "POST" }), params({ teamId: TEAM }));
    expect(guest.status).toBe(403);
  });

  it("answers 429 with Retry-After when the person used up their AI calls", async () => {
    vi.mocked(takeAiQuota).mockRejectedValueOnce(new AiRateLimitError("bundle"));
    setClient(
      fakeClient({
        tables: { teams: [{ data: { id: TEAM } }], feedback_threads: [{ data: [{ id: "a", kind: "hint", body: "x" }, { id: "b", kind: "hint", body: "y" }] }] },
        rpc: { is_guest_for_team: [{ data: false }] },
      }),
    );
    const res = await postBundle(new Request("http://localhost", { method: "POST" }), params({ teamId: TEAM }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
    expect(await errorCode(res)).toBe("rate_limited");
    expect(bundleFeedback).not.toHaveBeenCalled();
  });

  it("answers 503 when every AI provider fails", async () => {
    vi.mocked(bundleFeedback).mockRejectedValueOnce(new Error("overloaded"));
    setClient(
      fakeClient({
        tables: { teams: [{ data: { id: TEAM } }], feedback_threads: [{ data: [{ id: "a", kind: "hint", body: "x" }, { id: "b", kind: "hint", body: "y" }] }] },
        rpc: { is_guest_for_team: [{ data: false }] },
      }),
    );
    const res = await postBundle(new Request("http://localhost", { method: "POST" }), params({ teamId: TEAM }));
    expect(res.status).toBe(503);
    expect(await errorCode(res)).toBe("bundle_failed");
  });
});
