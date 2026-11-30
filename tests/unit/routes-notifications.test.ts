import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, fakeClient, jsonRequest, type FakeClient } from "./support/fake-supabase";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/db/server", () => ({ createClient: async () => state.client }));

import { POST as markRead } from "@/app/api/notifications/read/route";

const setClient = (c: FakeClient) => ((state.client = c), c);
beforeEach(() => vi.clearAllMocks());

describe("POST /api/notifications/read", () => {
  it("asks signed-out visitors to sign in", async () => {
    setClient(fakeClient({ userId: null }));
    expect((await markRead(jsonRequest({}))).status).toBe(401);
  });

  it("marks all when no ids are given, the given ones otherwise", async () => {
    const client = setClient(fakeClient({ rpc: { mark_notifications_read: [{ data: 3 }] } }));
    const res = await markRead(jsonRequest({}));
    expect(await res.json()).toEqual({ count: 3 });
    expect(argsOf(client, "rpc:mark_notifications_read", "rpc")).toEqual([{ p_ids: undefined }]);

    const id = "99999999-9999-4999-8999-999999999999";
    const one = setClient(fakeClient({ rpc: { mark_notifications_read: [{ data: 1 }] } }));
    await markRead(jsonRequest({ ids: [id] }));
    expect(argsOf(one, "rpc:mark_notifications_read", "rpc")).toEqual([{ p_ids: [id] }]);
  });

  it("rejects ids that are not uuids without touching the database", async () => {
    const client = setClient(fakeClient());
    expect((await markRead(jsonRequest({ ids: ["1 or 1=1"] }))).status).toBe(400);
    expect(client.queries).toHaveLength(0);
  });
});
